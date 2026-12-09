import type { GithubClient } from '../github/github-client.js';
import { PrFetcher } from '../github/pr-fetcher.js';
import { extractChangedFunctions } from '../github/diff-parser.js';
import type { PrAnalysisResult } from './types.js';
import { logger } from '../../config/logger.js';

/** Maximum number of related source files to fetch for context. */
const MAX_CONTEXT_FILES = 20;

/** File extensions considered "source" when gathering context. */
const SOURCE_EXTENSIONS = new Set([
    '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
    '.py', '.go', '.rs', '.java', '.kt', '.rb', '.php',
    '.c', '.h', '.cpp', '.hpp', '.cs', '.swift', '.scala',
]);

function isSourceFile(path: string): boolean {
    const dot = path.lastIndexOf('.');
    if (dot === -1) return false;
    return SOURCE_EXTENSIONS.has(path.slice(dot).toLowerCase());
}

/**
 * Analyses a pull request by fetching its data and enriching it with
 * surrounding repository context (related file contents and a caller map).
 */
export class PrAnalyzer {
    private readonly client: GithubClient;
    private readonly fetcher: PrFetcher;

    constructor(client: GithubClient) {
        this.client = client;
        this.fetcher = new PrFetcher(client);
    }

    /**
     * Fetches PR data, gathers up to {@link MAX_CONTEXT_FILES} related source
     * files for context, and builds a simple caller map by searching for
     * changed function names across the fetched files.
     */
    async analyze(owner: string, repo: string, prNumber: number): Promise<PrAnalysisResult> {
        const prData = await this.fetcher.fetchPrData(owner, repo, prNumber);
        const baseRef = prData.metadata.base_ref || 'main';

        // Collect candidate functions changed in this PR.
        const changedFunctions = new Set<string>();
        for (const file of prData.files) {
            if (!file.patch) continue;
            for (const name of extractChangedFunctions(file.patch)) {
                changedFunctions.add(name);
            }
        }

        // Select related source files to fetch for context (changed source
        // files first, capped at MAX_CONTEXT_FILES).
        const contextPaths = prData.files
            .filter((f) => f.change_type !== 'deleted' && isSourceFile(f.path))
            .map((f) => f.path)
            .slice(0, MAX_CONTEXT_FILES);

        const fileContexts = new Map<string, string>();
        await Promise.all(
            contextPaths.map(async (path) => {
                try {
                    const content = await this.client.getFileContent(owner, repo, path, baseRef);
                    fileContexts.set(path, content);
                } catch (error) {
                    // A single unreadable file should not fail the whole analysis.
                    logger.warn('Failed to fetch context file', { owner, repo, path, error: String(error) });
                }
            })
        );

        const callerMap = this.buildCallerMap(changedFunctions, fileContexts);

        logger.info(
            'PR analysis complete',
            {
                owner,
                repo,
                prNumber,
                contextFiles: fileContexts.size,
                changedFunctions: changedFunctions.size,
            }
        );

        return {
            prData,
            fileContexts,
            callerMap,
        };
    }

    /**
     * Builds a caller map by scanning each fetched file's content for
     * references to the changed function names. A "caller" here is any file
     * that mentions the function name outside of its own definition line —
     * a deliberately simple heuristic suitable for providing review context.
     */
    private buildCallerMap(
        functions: Set<string>,
        fileContexts: Map<string, string>
    ): Map<string, string[]> {
        const callerMap = new Map<string, string[]>();

        for (const fn of functions) {
            callerMap.set(fn, []);
        }

        if (functions.size === 0) {
            return callerMap;
        }

        for (const [path, content] of fileContexts.entries()) {
            const lines = content.split('\n');
            for (const fn of functions) {
                const callers: string[] = [];
                const escaped = fn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                // Match the name used as a call site: name followed by '('.
                const callPattern = new RegExp(`\\b${escaped}\\s*\\(`, 'g');

                for (let i = 0; i < lines.length; i++) {
                    const line = lines[i];
                    // Skip the definition line itself (e.g. "function foo(" or "def foo(").
                    const isDefinition =
                        new RegExp(`\\b(?:function|def|func)\\s+${escaped}\\b`).test(line) ||
                        new RegExp(`\\b${escaped}\\s*=\\s*(?:async\\s*)?(?:\\([^)]*\\)\\s*)?=>`).test(line);
                    if (isDefinition) continue;

                    if (callPattern.test(line)) {
                        callers.push(`${path}:${i + 1}`);
                        callPattern.lastIndex = 0;
                    }
                }

                if (callers.length > 0) {
                    callerMap.get(fn)?.push(...callers);
                }
            }
        }

        return callerMap;
    }
}
