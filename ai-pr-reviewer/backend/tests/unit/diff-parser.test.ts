import { describe, it, expect } from 'vitest';
import {
    parseDiff,
    extractChangedFunctions,
} from '../../src/modules/github/diff-parser.js';

describe('parseDiff', () => {
    it('parses a simple diff with one hunk', () => {
        const patch = [
            'diff --git a/src/foo.ts b/src/foo.ts',
            'index 1234567..89abcde 100644',
            '--- a/src/foo.ts',
            '+++ b/src/foo.ts',
            '@@ -1,3 +1,4 @@',
            ' function foo() {',
            "   return 'a';",
            "+  return 'b';",
            ' }',
        ].join('\n');

        const hunks = parseDiff(patch, 'src/foo.ts');
        expect(hunks).toHaveLength(1);
        expect(hunks[0].startLine).toBe(1);
        expect(hunks[0].addedLines).toEqual(["  return 'b';"]);
        expect(hunks[0].removedLines).toEqual([]);
    });

    it('captures removed lines in a hunk', () => {
        const patch = [
            '@@ -1,3 +1,2 @@',
            ' line one',
            '-line two',
            ' line three',
        ].join('\n');

        const hunks = parseDiff(patch, 'file.txt');
        expect(hunks).toHaveLength(1);
        expect(hunks[0].removedLines).toEqual(['line two']);
        expect(hunks[0].addedLines).toEqual([]);
    });

    it('parses multiple hunks', () => {
        const patch = [
            '@@ -1,2 +1,3 @@',
            ' a',
            '+b',
            ' c',
            '@@ -10,2 +11,3 @@',
            ' x',
            '+y',
            ' z',
        ].join('\n');

        const hunks = parseDiff(patch, 'file.txt');
        expect(hunks).toHaveLength(2);
        expect(hunks[0].startLine).toBe(1);
        expect(hunks[0].addedLines).toEqual(['b']);
        expect(hunks[1].startLine).toBe(11);
        expect(hunks[1].addedLines).toEqual(['y']);
    });

    it('returns an empty array for an empty diff', () => {
        expect(parseDiff('', 'file.txt')).toEqual([]);
    });

    it('returns an empty array for a whitespace-only diff', () => {
        expect(parseDiff('   \n  \n ', 'file.txt')).toEqual([]);
    });

    it('handles a binary file diff gracefully', () => {
        const patch = [
            'diff --git a/image.png b/image.png',
            'index 0000000..1111111 100644',
            'Binary files a/image.png and b/image.png differ',
        ].join('\n');

        expect(parseDiff(patch, 'image.png')).toEqual([]);
    });

    it('ignores the no-newline-at-end-of-file marker', () => {
        const patch = [
            '@@ -1,1 +1,1 @@',
            '-old',
            '+new',
            '\\ No newline at end of file',
        ].join('\n');

        const hunks = parseDiff(patch, 'file.txt');
        expect(hunks).toHaveLength(1);
        expect(hunks[0].addedLines).toEqual(['new']);
        expect(hunks[0].removedLines).toEqual(['old']);
    });

    it('truncates very large diffs without throwing', () => {
        // Build a diff well over the 500k char cap.
        const bigLine = 'x'.repeat(1000);
        const lines: string[] = ['@@ -1,1 +1,1 @@'];
        for (let i = 0; i < 600; i++) {
            lines.push(`+${bigLine}`);
        }
        const patch = lines.join('\n');
        expect(patch.length).toBeGreaterThan(500_000);

        // Should not throw and should return some parsed hunks.
        const hunks = parseDiff(patch, 'big.txt');
        expect(Array.isArray(hunks)).toBe(true);
        expect(hunks.length).toBeGreaterThanOrEqual(1);
    });
});

describe('extractChangedFunctions', () => {
    it('extracts named JS functions from added lines', () => {
        const diff = [
            '@@ -1,1 +1,3 @@',
            '+function calculateTotal(items) {',
            '+  return items.reduce((a, b) => a + b, 0);',
            '+}',
        ].join('\n');

        const names = extractChangedFunctions(diff);
        expect(names).toContain('calculateTotal');
    });

    it('extracts arrow-function assignments', () => {
        const diff = [
            '@@ -1,1 +1,2 @@',
            '+const formatPrice = (value) => value.toFixed(2);',
        ].join('\n');

        const names = extractChangedFunctions(diff);
        expect(names).toContain('formatPrice');
    });

    it('extracts Python def declarations', () => {
        const diff = [
            '@@ -1,1 +1,2 @@',
            '+def compute_total(items):',
            '+    return sum(items)',
        ].join('\n');

        const names = extractChangedFunctions(diff);
        expect(names).toContain('compute_total');
    });

    it('skips removed lines when extracting functions', () => {
        const diff = [
            '@@ -1,2 +1,1 @@',
            '-function oldFunction() {',
            '+function newFunction() {',
        ].join('\n');

        const names = extractChangedFunctions(diff);
        expect(names).toContain('newFunction');
        expect(names).not.toContain('oldFunction');
    });

    it('does not report keywords as function names', () => {
        const diff = [
            '@@ -1,1 +1,2 @@',
            '+if (condition) {',
            '+  doSomething();',
        ].join('\n');

        const names = extractChangedFunctions(diff);
        expect(names).not.toContain('if');
    });

    it('returns an empty array for an empty diff', () => {
        expect(extractChangedFunctions('')).toEqual([]);
    });

    it('deduplicates repeated function names', () => {
        const diff = [
            '@@ -1,1 +1,3 @@',
            '+function helper() {}',
            '+function helper() {}',
        ].join('\n');

        const names = extractChangedFunctions(diff);
        expect(names.filter((n) => n === 'helper')).toHaveLength(1);
    });
});
