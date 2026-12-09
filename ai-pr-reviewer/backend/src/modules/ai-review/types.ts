import { z } from 'zod';

/**
 * Severity levels for a review finding, ordered from most to least severe.
 */
export const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export type Severity = (typeof SEVERITIES)[number];

/**
 * Categories a finding can belong to.
 */
export const FINDING_CATEGORIES = [
    'breaking_change',
    'bug',
    'security',
    'performance',
    'missing_requirement',
    'edge_case',
    'code_quality',
    'test_coverage',
] as const;
export type FindingCategory = (typeof FINDING_CATEGORIES)[number];

/**
 * Whether a finding has been verified against the codebase or is only an
 * AI-generated hypothesis.
 */
export const VERIFICATION_STATUSES = ['confirmed', 'unverified'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

/**
 * The pipeline stage that produced a finding.
 */
export const STAGE_NAMES = [
    'requirement-analysis',
    'changed-file-analysis',
    'dependency-analysis',
    'breaking-change-analysis',
    'bug-detection',
    'security-analysis',
    'test-coverage-analysis',
    'final-deduplication',
] as const;
export type StageName = (typeof STAGE_NAMES)[number];

/**
 * A single issue identified by the reviewer.
 */
export interface Finding {
    /** Stable identifier, assigned after deduplication if not provided. */
    id?: string;
    severity: Severity;
    category: FindingCategory;
    title: string;
    file_path: string;
    line_start?: number;
    line_end?: number;
    description: string;
    why_it_matters: string;
    trigger_scenario?: string;
    suggested_fix?: string;
    code_evidence?: string;
    verification_status: VerificationStatus;
    stage: StageName;
}

/**
 * Zod schema describing the shape of a single finding as returned by the AI.
 * Used both for validating structured outputs and for normalising findings
 * produced by each stage.
 */
export const FindingSchema = z.object({
    id: z.string().optional(),
    severity: z.enum(SEVERITIES),
    category: z.enum(FINDING_CATEGORIES),
    title: z.string().min(1),
    file_path: z.string().min(1),
    line_start: z.number().int().positive().optional(),
    line_end: z.number().int().positive().optional(),
    description: z.string().min(1),
    why_it_matters: z.string().min(1),
    trigger_scenario: z.string().optional(),
    suggested_fix: z.string().optional(),
    code_evidence: z.string().optional(),
    verification_status: z.enum(VERIFICATION_STATUSES).default('unverified'),
    stage: z.enum(STAGE_NAMES),
});

export type FindingInput = z.infer<typeof FindingSchema>;

/**
 * Result of checking whether a requirement extracted from the PR description
 * is implemented by the changes.
 */
export interface RequirementCheckResult {
    requirement_text: string;
    status: 'implemented' | 'partial' | 'missing';
    evidence?: string;
    file_path?: string;
    notes?: string;
}

export const RequirementCheckResultSchema = z.object({
    requirement_text: z.string().min(1),
    status: z.enum(['implemented', 'partial', 'missing']),
    evidence: z.string().optional(),
    file_path: z.string().optional(),
    notes: z.string().optional(),
});

/**
 * Token usage for a single LLM call.
 */
export interface TokenUsage {
    input: number;
    output: number;
}

/**
 * The outcome of running one pipeline stage.
 */
export interface StageResult {
    stage: StageName;
    findings: Finding[];
    metadata: Record<string, unknown>;
    tokenUsage: TokenUsage;
}

/**
 * A missing test scenario identified during test coverage analysis.
 */
export interface MissingTestScenario {
    description: string;
    file_path?: string;
}

/**
 * A test that was reviewed but could not be executed, with the reason why.
 */
export interface UnexecutedTestReason {
    test_name: string;
    reason: string;
}

/**
 * Aggregate assessment of the tests touched by the PR.
 */
export interface TestAssessmentResult {
    tests_reviewed: number;
    tests_executed: number;
    tests_passed: number;
    tests_failed: number;
    missing_scenarios: MissingTestScenario[];
    unexecuted_reasons: UnexecutedTestReason[];
    summary?: string;
}

export const TestAssessmentResultSchema = z.object({
    tests_reviewed: z.number().int().nonnegative().default(0),
    tests_executed: z.number().int().nonnegative().default(0),
    tests_passed: z.number().int().nonnegative().default(0),
    tests_failed: z.number().int().nonnegative().default(0),
    missing_scenarios: z.array(
        z.object({
            description: z.string().min(1),
            file_path: z.string().optional(),
        })
    ).default([]),
    unexecuted_reasons: z.array(
        z.object({
            test_name: z.string().min(1),
            reason: z.string().min(1),
        })
    ).default([]),
    summary: z.string().optional(),
});

/**
 * The final result of running the full review pipeline.
 */
export interface PipelineResult {
    allStageResults: StageResult[];
    deduplicatedFindings: Finding[];
    requirementChecks: RequirementCheckResult[];
    testAssessment: TestAssessmentResult;
}

/**
 * Overall verdict for the PR.
 */
export const VERDICTS = ['ready_to_merge', 'needs_changes', 'review_incomplete'] as const;
export type Verdict = (typeof VERDICTS)[number];

/**
 * Derives an overall verdict from the deduplicated findings.
 *
 * - Any critical/high finding → needs_changes
 * - Only medium/low findings → ready_to_merge (with minor notes)
 * - No findings at all → ready_to_merge
 */
export function deriveVerdict(findings: Finding[]): Verdict {
    if (findings.length === 0) {
        return 'ready_to_merge';
    }
    const hasBlocking = findings.some(
        (f) => f.severity === 'critical' || f.severity === 'high'
    );
    return hasBlocking ? 'needs_changes' : 'ready_to_merge';
}
