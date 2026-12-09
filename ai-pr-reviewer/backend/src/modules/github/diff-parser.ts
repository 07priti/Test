/**
 * Lightweight unified-diff parsing utilities.
 */

export interface ParsedHunk {
    /** 1-based start line in the new file. */
    startLine: number;
    /** 1-based end line in the new file. */
    endLine: number;
    addedLines: string[];
    removedLines: string[];
    /** Surrounding context lines (unchanged) captured with the hunk. */
    context: string;
}

interface HunkHeader {
    oldStart: number;
    oldCount: number;
    newStart: number;
    newCount: number;
}

const MAX_DIFF_CHARS = 500_000;

/**
 * Parses a unified diff patch into structured hunks.
 *
 * Handles edge cases:
 * - Empty or whitespace-only patches return an empty array.
 * - Binary files (no parseable hunks) return an empty array.
 * - Very large diffs are truncated to {@link MAX_DIFF_CHARS} to bound memory.
 */
export function parseDiff(patch: string, _filePath: string): ParsedHunk[] {
    if (!patch || patch.trim().length === 0) {
        return [];
    }

    // Guard against pathologically large diffs.
    const source = patch.length > MAX_DIFF_CHARS ? patch.slice(0, MAX_DIFF_CHARS) : patch;

    const lines = source.split('\n');
    const hunks: ParsedHunk[] = [];

    let current: HunkHeader | null = null;
    let newLine = 0;
    let oldLine = 0;
    let addedLines: string[] = [];
    let removedLines: string[] = [];
    let contextLines: string[] = [];
    let sawAnyHunkContent = false;

    const flush = (): void => {
        if (current && (addedLines.length > 0 || removedLines.length > 0)) {
            const endLine = Math.max(newLine, current.newStart + current.newCount - 1);
            hunks.push({
                startLine: current.newStart,
                endLine,
                addedLines,
                removedLines,
                context: contextLines.join('\n'),
            });
        }
        current = null;
        addedLines = [];
        removedLines = [];
        contextLines = [];
    };

    for (const rawLine of lines) {
        const hunkMatch = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(rawLine);
        if (hunkMatch) {
            flush();
            current = {
                oldStart: parseInt(hunkMatch[1], 10),
                oldCount: hunkMatch[2] !== undefined ? parseInt(hunkMatch[2], 10) : 1,
                newStart: parseInt(hunkMatch[3], 10),
                newCount: hunkMatch[4] !== undefined ? parseInt(hunkMatch[4], 10) : 1,
            };
            oldLine = current.oldStart;
            newLine = current.newStart;
            continue;
        }

        if (!current) {
            // Skip file headers (diff --git, index, ---, +++, etc.)
            continue;
        }

        if (rawLine.startsWith('+++') || rawLine.startsWith('---')) {
            continue;
        }
        if (rawLine.startsWith('Binary files') || rawLine.includes('Binary files differ')) {
            // Binary file — nothing to parse.
            flush();
            continue;
        }

        if (rawLine.startsWith('+')) {
            addedLines.push(rawLine.slice(1));
            newLine += 1;
            sawAnyHunkContent = true;
        } else if (rawLine.startsWith('-')) {
            removedLines.push(rawLine.slice(1));
            oldLine += 1;
            sawAnyHunkContent = true;
        } else if (rawLine.startsWith('\\')) {
            // "\ No newline at end of file" marker — ignore.
            continue;
        } else {
            // Context line (leading space or empty).
            contextLines.push(rawLine.replace(/^ /, ''));
            oldLine += 1;
            newLine += 1;
        }
    }

    flush();

    if (!sawAnyHunkContent) {
        // Likely a binary or otherwise unparseable patch.
        return [];
    }

    return hunks;
}

/**
 * Extracts candidate function/method names from a diff by inspecting added
 * and modified lines for common declaration patterns (JS/TS, Python, Go,
 * Java/C-style). This is intentionally heuristic.
 */
export function extractChangedFunctions(diff: string): string[] {
    if (!diff || diff.trim().length === 0) {
        return [];
    }

    const source = diff.length > MAX_DIFF_CHARS ? diff.slice(0, MAX_DIFF_CHARS) : diff;
    const found = new Set<string>();

    const patterns: RegExp[] = [
        // JS/TS: function foo(), async function foo(), const foo = () =>, class methods
        /\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g,
        /\b(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g,
        /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(?[^)]*\)?\s*=>/g,
        /^\s*(?:public|private|protected|static|async|\s)*\s*([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{?/gm,
        // Python: def foo(
        /^\s*def\s+([A-Za-z_]\w*)\s*\(/gm,
        // Go: func (recv) Name( / func Name(
        /\bfunc\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*\(/g,
        // Java/C#: (public|private...) ReturnType name(
        /\b(?:public|private|protected|internal|static)\s+(?:final\s+|abstract\s+|synchronized\s+)*[\w<>\[\],\s]+\s+([A-Za-z_]\w*)\s*\(/g,
    ];

    const lines = source.split('\n');
    for (const line of lines) {
        // Only consider added or context lines (skip pure removals & headers).
        if (line.startsWith('-') || line.startsWith('---') || line.startsWith('+++') || line.startsWith('@@')) {
            continue;
        }
        const content = line.replace(/^[+\s]/, '');

        for (const pattern of patterns) {
            pattern.lastIndex = 0;
            let match: RegExpExecArray | null;
            while ((match = pattern.exec(content)) !== null) {
                const name = match[1];
                if (name && !isKeyword(name)) {
                    found.add(name);
                }
            }
        }
    }

    return Array.from(found);
}

const KEYWORDS = new Set([
    'if', 'else', 'for', 'while', 'switch', 'case', 'catch', 'return', 'function',
    'new', 'delete', 'typeof', 'instanceof', 'in', 'of', 'do', 'try', 'finally',
    'throw', 'class', 'extends', 'super', 'import', 'export', 'default', 'from',
    'as', 'async', 'await', 'yield', 'void', 'this', 'null', 'undefined', 'true',
    'false', 'const', 'let', 'var', 'def', 'lambda', 'elif', 'except', 'with',
    'pass', 'break', 'continue', 'public', 'private', 'protected', 'static',
    'final', 'abstract', 'synchronized', 'interface', 'enum', 'struct', 'type',
]);

function isKeyword(name: string): boolean {
    return KEYWORDS.has(name);
}
