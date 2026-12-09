import { describe, it, expect } from 'vitest';
import { determineVerdict } from '../../src/modules/reports/verdict.js';
import type {
    Finding,
    PipelineResult,
    StageResult,
} from '../../src/modules/ai-review/types.js';

function makeFinding(overrides: Partial<Finding> = {}): Finding {
    return {
        severity: 'low',
        category: 'code_quality',
        title: 'A finding',
        file_path: 'src/foo.ts',
        description: 'desc',
        why_it_matters: 'matters',
        verification_status: 'unverified',
        stage: 'bug-detection',
        ...overrides,
    };
}

function makeStageResult(overrides: Partial<StageResult> = {}): StageResult {
    return {
        stage: 'bug-detection',
        findings: [],
        metadata: {},
        tokenUsage: { input: 0, output: 0 },
        ...overrides,
    };
}

function makePipelineResult(
    overrides: Partial<PipelineResult> = {}
): PipelineResult {
    return {
        allStageResults: [makeStageResult()],
        deduplicatedFindings: [],
        requirementChecks: [],
        testAssessment: {
            tests_reviewed: 0,
            tests_executed: 0,
            tests_passed: 0,
            tests_failed: 0,
            missing_scenarios: [],
            unexecuted_reasons: [],
        },
        ...overrides,
    };
}

describe('determineVerdict', () => {
    it('returns ready_to_merge when there are no findings and no failed stages', () => {
        const result = determineVerdict(makePipelineResult());
        expect(result).toBe('ready_to_merge');
    });

    it('returns needs_changes when a critical finding exists', () => {
        const result = determineVerdict(
            makePipelineResult({
                deduplicatedFindings: [makeFinding({ severity: 'critical' })],
            })
        );
        expect(result).toBe('needs_changes');
    });

    it('returns needs_changes when a high finding exists', () => {
        const result = determineVerdict(
            makePipelineResult({
                deduplicatedFindings: [makeFinding({ severity: 'high' })],
            })
        );
        expect(result).toBe('needs_changes');
    });

    it('returns review_incomplete when any stage is marked incomplete', () => {
        const result = determineVerdict(
            makePipelineResult({
                allStageResults: [
                    makeStageResult(),
                    makeStageResult({
                        stage: 'security-analysis',
                        metadata: { incomplete: true },
                    }),
                ],
                // Even with blocking findings, an incomplete stage wins.
                deduplicatedFindings: [makeFinding({ severity: 'critical' })],
            })
        );
        expect(result).toBe('review_incomplete');
    });

    it('treats only medium/low findings as needs_changes (conservative default)', () => {
        const result = determineVerdict(
            makePipelineResult({
                deduplicatedFindings: [
                    makeFinding({ severity: 'medium' }),
                    makeFinding({ severity: 'low' }),
                ],
            })
        );
        expect(result).toBe('needs_changes');
    });

    it('prioritises review_incomplete over a clean finding set', () => {
        const result = determineVerdict(
            makePipelineResult({
                allStageResults: [
                    makeStageResult({ metadata: { incomplete: true } }),
                ],
                deduplicatedFindings: [],
            })
        );
        expect(result).toBe('review_incomplete');
    });

    it('boundary: a single low finding still yields needs_changes', () => {
        const result = determineVerdict(
            makePipelineResult({
                deduplicatedFindings: [makeFinding({ severity: 'low' })],
            })
        );
        expect(result).toBe('needs_changes');
    });

    it('boundary: multiple non-blocking findings without failure stay needs_changes', () => {
        const result = determineVerdict(
            makePipelineResult({
                deduplicatedFindings: [
                    makeFinding({ severity: 'medium' }),
                    makeFinding({ severity: 'medium' }),
                ],
            })
        );
        expect(result).toBe('needs_changes');
    });
});
