/**
 * Parses and validates GitHub pull request URLs.
 */

export interface ParsedPrUrl {
    owner: string;
    repo: string;
    prNumber: number;
}

const GITHUB_PR_PATTERN = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)(?:[/?#].*)?$/i;

/**
 * Parses a GitHub PR URL into its components.
 *
 * Accepts both `http` and `https`, with or without `www.`, and tolerates a
 * trailing slash, query string, or fragment. Rejects non-GitHub hosts and
 * malformed URLs with descriptive errors.
 *
 * @throws {Error} if the URL is not a valid GitHub pull request URL.
 */
export function parsePrUrl(url: string): ParsedPrUrl {
    if (typeof url !== 'string' || url.trim().length === 0) {
        throw new Error('PR URL must be a non-empty string');
    }

    const trimmed = url.trim();

    let parsed: URL;
    try {
        parsed = new URL(trimmed);
    } catch {
        throw new Error(`Invalid URL: "${trimmed}". Expected format https://github.com/{owner}/{repo}/pull/{number}`);
    }

    const host = parsed.hostname.toLowerCase();
    const allowedHosts = ['github.com', 'www.github.com'];
    if (!allowedHosts.includes(host)) {
        throw new Error(
            `Unsupported host "${parsed.hostname}". Only GitHub pull request URLs are supported (e.g. https://github.com/{owner}/{repo}/pull/{number})`
        );
    }

    const match = GITHUB_PR_PATTERN.exec(trimmed);
    if (!match) {
        throw new Error(
            `URL does not match the expected GitHub PR format: "${trimmed}". ` +
            'Expected https://github.com/{owner}/{repo}/pull/{number}'
        );
    }

    const [, owner, repo, numberStr] = match;
    const prNumber = parseInt(numberStr, 10);

    if (!Number.isFinite(prNumber) || prNumber <= 0) {
        throw new Error(`Invalid PR number "${numberStr}" in URL: "${trimmed}". PR numbers must be positive integers.`);
    }

    return { owner, repo, prNumber };
}
