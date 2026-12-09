import type {
    Finding,
    RequirementCheckResult,
    TestAssessmentResult,
    Verdict,
} from '../ai-review/types.js';

/**
 * High-level information about the pull request under review.
 */
export interface PrInfo {
    url: string;
    title: string;
    owner: string;
    repo: string;
    prNumber: number;
    baseBranch: string;
    headBranch: string;
    totalFilesChanged: number;
}

/**
 * Aggregate counts for the findings produced by a review.
 */
export interface ReviewSummary {
    totalFindings: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    missingRequirements: number;
    potentialBreakingChanges: number;
}

/**
 * The final, fully-assembled report for a single review session.
 */
export interface ReviewReport {
    sessionId: string;
    prInfo: PrInfo;
    summary: ReviewSummary;
    findings: Finding[];
    requirementChecks: RequirementCheckResult[];
    testAssessment: TestAssessmentResult;
    verdict: Verdict;
}
