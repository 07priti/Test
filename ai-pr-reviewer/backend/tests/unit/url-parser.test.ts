import { describe, it, expect } from 'vitest';
import { parsePrUrl } from '../../src/modules/pull-requests/url-parser.js';

describe('parsePrUrl', () => {
    describe('valid URLs', () => {
        it('parses a standard GitHub PR URL', () => {
            const result = parsePrUrl('https://github.com/owner/repo/pull/123');
            expect(result).toEqual({ owner: 'owner', repo: 'repo', prNumber: 123 });
        });

        it('accepts http (non-TLS) scheme', () => {
            const result = parsePrUrl('http://github.com/owner/repo/pull/456');
            expect(result).toEqual({ owner: 'owner', repo: 'repo', prNumber: 456 });
        });

        it('accepts a www-prefixed host', () => {
            const result = parsePrUrl('https://www.github.com/owner/repo/pull/789');
            expect(result).toEqual({ owner: 'owner', repo: 'repo', prNumber: 789 });
        });

        it('handles a trailing slash', () => {
            const result = parsePrUrl('https://github.com/owner/repo/pull/123/');
            expect(result).toEqual({ owner: 'owner', repo: 'repo', prNumber: 123 });
        });

        it('handles query parameters', () => {
            const result = parsePrUrl(
                'https://github.com/owner/repo/pull/123?tab=files&diff=split'
            );
            expect(result).toEqual({ owner: 'owner', repo: 'repo', prNumber: 123 });
        });

        it('handles a fragment identifier', () => {
            const result = parsePrUrl('https://github.com/owner/repo/pull/123#comments');
            expect(result).toEqual({ owner: 'owner', repo: 'repo', prNumber: 123 });
        });

        it('trims surrounding whitespace', () => {
            const result = parsePrUrl('  https://github.com/owner/repo/pull/123  ');
            expect(result).toEqual({ owner: 'owner', repo: 'repo', prNumber: 123 });
        });
    });

    describe('invalid URLs', () => {
        it('rejects an empty string', () => {
            expect(() => parsePrUrl('')).toThrow(/non-empty string/i);
        });

        it('rejects a whitespace-only string', () => {
            expect(() => parsePrUrl('   ')).toThrow(/non-empty string/i);
        });

        it('rejects a non-URL string', () => {
            expect(() => parsePrUrl('not a url at all')).toThrow(/Invalid URL/i);
        });

        it('rejects a non-GitHub domain', () => {
            expect(() => parsePrUrl('https://gitlab.com/owner/repo/pull/123')).toThrow(
                /Unsupported host/i
            );
        });

        it('rejects a github subdomain that is not github.com', () => {
            expect(() => parsePrUrl('https://evil-github.com/owner/repo/pull/123')).toThrow(
                /Unsupported host/i
            );
        });

        it('rejects a URL that is not a pull request path', () => {
            expect(() => parsePrUrl('https://github.com/owner/repo/issues/123')).toThrow(
                /does not match the expected GitHub PR format/i
            );
        });

        it('rejects a URL missing the PR number', () => {
            expect(() => parsePrUrl('https://github.com/owner/repo/pull/')).toThrow();
        });

        it('rejects a URL with a non-numeric PR number', () => {
            expect(() => parsePrUrl('https://github.com/owner/repo/pull/abc')).toThrow();
        });
    });

    describe('edge cases', () => {
        it('parses very large PR numbers', () => {
            const result = parsePrUrl('https://github.com/owner/repo/pull/999999999');
            expect(result.prNumber).toBe(999999999);
        });

        it('parses owner and repo with dots and hyphens', () => {
            const result = parsePrUrl(
                'https://github.com/my-org.co/some-repo_name/pull/42'
            );
            expect(result.owner).toBe('my-org.co');
            expect(result.repo).toBe('some-repo_name');
            expect(result.prNumber).toBe(42);
        });

        it('parses single-character owner and repo', () => {
            const result = parsePrUrl('https://github.com/a/b/pull/1');
            expect(result).toEqual({ owner: 'a', repo: 'b', prNumber: 1 });
        });

        it('preserves case in owner and repo', () => {
            const result = parsePrUrl('https://github.com/MyOrg/MyRepo/pull/10');
            expect(result.owner).toBe('MyOrg');
            expect(result.repo).toBe('MyRepo');
        });
    });
});
