import { Octokit } from '@octokit/rest';
import { withRetry, isRateLimitError, isTransientError } from '../../utils/retry.js';
import { logger } from '../../config/logger.js';
import type { CommitInfo, FileChange, PrMetadata } from './types.js';

/**
 * Error thrown when the GitHub API rate limit has been exceeded.
 */
export class RateLimitError extends Error {
    public readonly resetAt: Date;

    constructor(resetAt: Date) {
        super(`GitHub API rate limit exceeded. Resets at ${resetAt.toISOString()}`);
        this.name = 'RateLimitError';
        this.resetAt = resetAt;
    }
}

interface RetryableRequest<T> {
    execute: () => Promise<T>;
    label: string;
}

/**
 * Wraps an Octokit instance and adds retry-with-backoff plus explicit
 * rate-limit handling around every request.
 */
export class GithubClient {
    private readonly octokit: Octokit;
    private readonly token: string;

    constructor(token: string) {
        if (!token || token.trim().length === 0) {
            throw new Error('GithubClient requires a non-empty GitHub token');
        }
        this.token = token;
        this.octokit = new Octokit({ auth: token });
    }

    /**
     * Executes a GitHub API request with exponential backoff. Rate-limit
     * errors are surfaced as {@link RateLimitError} after retries are
     * exhausted so callers can react (e.g. queue the job).
     */
    private async request<T>(req: RetryableRequest<T>): Promise<T> {
        return withRetry(
            async () => {
                try {
                    return await req.execute();
                } catch (error) {
                    const status = (error as { status?: number })?.status;
                    if (status === 403 || status === 429) {
                        const resetHeader = (error as { headers?: Record<string, string> })?.headers?.['x-ratelimit-reset'];
                        const resetAt = resetHeader ? new Date(Number(resetHeader) * 1000) : new Date(Date.now() + 60_000);
                        logger.warn('GitHub rate limit hit', { label: req.label, status });
                        throw new RateLimitError(resetAt);
                    }
                    throw error;
                }
            },
            {
                maxRetries: 4,
                baseDelayMs: 1000,
                maxDelayMs: 30_000,
                shouldRetry: (error) => {
                    if (error instanceof RateLimitError) {
                        // Wait for the rate limit to reset rather than hammering.
                        return true;
                    }
                    return isTransientError(error) || isRateLimitError(error);
                },
            }
        );
    }

    /**
     * Fetches PR metadata (title, body, refs, author, state).
     */
    async getPr(owner: string, repo: string, prNumber: number): Promise<PrMetadata> {
        const result = await this.request<{ data: any }>({
            label: `getPr(${owner}/${repo}#${prNumber})`,
            execute: () => this.octokit.pulls.get({ owner, repo, pull_number: prNumber }),
        });

        const pr = result.data;
        return {
            number: pr.number,
            title: pr.title ?? '',
            body: pr.body ?? null,
            base_ref: pr.base?.ref ?? '',
            head_ref: pr.head?.ref ?? '',
            user: {
                login: pr.user?.login ?? 'unknown',
                id: pr.user?.id ?? 0,
                avatar_url: pr.user?.avatar_url,
            },
            state: pr.state === 'merged' ? 'merged' : pr.state === 'closed' ? 'closed' : 'open',
            html_url: pr.html_url ?? '',
        };
    }

    /**
     * Fetches all files changed in a PR, following pagination (GitHub caps
     * each page at 30 files).
     */
    async getPrFiles(owner: string, repo: string, prNumber: number): Promise<FileChange[]> {
        const files: FileChange[] = [];
        let page = 1;
        const perPage = 30;

        while (true) {
            const result = await this.request<{ data: any[] }>({
                label: `getPrFiles(${owner}/${repo}#${prNumber} p${page})`,
                execute: () =>
                    this.octokit.pulls.listFiles({
                        owner,
                        repo,
                        pull_number: prNumber,
                        per_page: perPage,
                        page,
                    }),
            });

            const batch = result.data;
            for (const f of batch) {
                files.push({
                    path: f.filename,
                    previous_path: f.previous_filename,
                    change_type: f.status === 'added' ? 'added' : f.status === 'removed' ? 'deleted' : f.status === 'renamed' ? 'renamed' : 'modified',
                    additions: f.additions ?? 0,
                    deletions: f.deletions ?? 0,
                    patch: f.patch,
                    raw_url: f.raw_url,
                });
            }

            if (batch.length < perPage) {
                break;
            }
            page += 1;
        }

        return files;
    }

    /**
     * Fetches all commits on a PR, following pagination.
     */
    async getPrCommits(owner: string, repo: string, prNumber: number): Promise<CommitInfo[]> {
        const commits: CommitInfo[] = [];
        let page = 1;
        const perPage = 100;

        while (true) {
            const result = await this.request<{ data: any[] }>({
                label: `getPrCommits(${owner}/${repo}#${prNumber} p${page})`,
                execute: () =>
                    this.octokit.pulls.listCommits({
                        owner,
                        repo,
                        pull_number: prNumber,
                        per_page: perPage,
                        page,
                    }),
            });

            const batch = result.data;
            for (const c of batch) {
                commits.push({
                    sha: c.sha,
                    message: c.commit?.message ?? '',
                    author: {
                        name: c.commit?.author?.name ?? c.author?.login ?? 'unknown',
                        email: c.commit?.author?.email ?? '',
                    },
                    date: c.commit?.author?.date ?? c.commit?.committer?.date ?? new Date().toISOString(),
                });
            }

            if (batch.length < perPage) {
                break;
            }
            page += 1;
        }

        return commits;
    }

    /**
     * Fetches the contents of a file at a given ref (branch, tag, or SHA).
     * Returns the decoded text content.
     */
    async getFileContent(owner: string, repo: string, path: string, ref: string): Promise<string> {
        const result = await this.request<{ data: any }>({
            label: `getFileContent(${owner}/${repo}:${path}@${ref})`,
            execute: () =>
                this.octokit.repos.getContent({
                    owner,
                    repo,
                    path,
                    ref,
                }),
        });

        const data = result.data;
        if (data.type === 'file' && typeof data.content === 'string') {
            // Content is base64-encoded by the GitHub API.
            return Buffer.from(data.content, 'base64').toString('utf-8');
        }
        if (typeof data.download_url === 'string') {
            // Fallback: fetch via download URL for LFS / large files.
            const response = await this.request<{ data: ArrayBuffer; status: number }>({
                label: `downloadFile(${owner}/${repo}:${path}@${ref})`,
                execute: async () => {
                    const res = await fetch(data.download_url, {
                        headers: { Authorization: `Bearer ${this.token}` },
                    });
                    if (!res.ok) {
                        throw new Error(`Failed to download file: HTTP ${res.status}`);
                    }
                    return { data: await res.arrayBuffer(), status: res.status };
                },
            });
            return Buffer.from(response.data).toString('utf-8');
        }
        throw new Error(`Could not read file content for ${path} at ${ref}`);
    }
}
