/**
 * Shared TypeScript types for the AI PR Code Reviewer frontend.
 * These mirror the JSON shapes returned by the backend API (see
 * specs/001-ai-pr-reviewer/contracts/api.md).
 */

export type Severity = 'critical' | 'high' | 'medium' | 'low';

export type Verdict = 'ready_to_merge' | 'needs_changes' | 'review_incomplete';

export type FindingCategory =
    | 'breaking_change'
    | 'bug'
    | 'security'
    | 'performance'
    | 'missing_requirement'
    | 'edge_case'
    | 'code_quality'
    | 'test_coverage';

export type VerificationStatus = 'confirmed' | 'unverified';

export type SessionStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

export type RequirementStatus = 'implemented' | 'partial' | 'missing';

/** A single issue identified by the reviewer. */
export interface Finding {
    id?: string;
    severity: Severity;
    category: FindingCategory;
    title: string;
    file_path: string;
    line_start?: number | null;
    line_end?: number | null;
    description: string;
    why_it_matters: string;
    trigger_scenario?: string | null;
    suggested_fix?: string | null;
    code_evidence?: string | null;
    verification_status: VerificationStatus;
    stage: string;
}

/** Result of checking whether a requirement is implemented. */
export interface RequirementCheck {
    id?: string;
    requirement_text: string;
    status: RequirementStatus;
    evidence?: string | null;
    file_path?: string | null;
    notes?: string | null;
}

/** A missing test scenario identified during coverage analysis. */
export interface MissingTestScenario {
    description: string;
    file_path?: string | null;
}

/** A reviewed test that could not be executed, with the reason why. */
export interface UnexecutedTestReason {
    test_name: string;
    reason: string;
}

/** Aggregate assessment of the tests touched by the PR. */
export interface TestAssessment {
    tests_reviewed: number;
    tests_executed: number;
    tests_passed: number;
    tests_failed: number;
    missing_scenarios: MissingTestScenario[];
    unexecuted_reasons: UnexecutedTestReason[];
    summary?: string | null;
}

/** High-level information about the pull request under review. */
export interface PrInfo {
    url: string;
    title: string;
    owner: string;
    repo: string;
    pr_number: number;
    base_branch: string;
    head_branch: string;
    total_files_changed: number;
}

/** Aggregate counts for the findings produced by a review. */
export interface SessionSummary {
    critical: number;
    high: number;
    medium: number;
    low: number;
    totalFindings: number;
}

/** The session row as returned by GET /reviews/:id. */
export interface ReviewSession {
    id: string;
    pr_url: string;
    owner: string;
    repo: string;
    pr_number: number;
    pr_title: string | null;
    base_branch: string | null;
    head_branch: string | null;
    status: SessionStatus;
    verdict: Verdict | null;
    total_files_changed: number | null;
    total_findings: number;
    critical_count: number;
    high_count: number;
    medium_count: number;
    low_count: number;
    token_usage_input: number;
    token_usage_output: number;
    error_message: string | null;
    created_at: string;
    completed_at: string | null;
}

/** Full response from GET /reviews/:id. */
export interface ReviewDetails {
    session: ReviewSession;
    summary: SessionSummary;
}

/** A single entry in the review history list. */
export interface HistoryItem {
    id: string;
    pr_title: string | null;
    owner: string;
    repo: string;
    pr_number: number;
    status: SessionStatus;
    verdict: Verdict | null;
    total_findings: number;
    critical_count: number;
    created_at: string;
}

/** Response envelope for paginated lists. */
export interface Paginated<T> {
    items: T[];
    total: number;
    page: number;
    limit: number;
}

/** Filters accepted by the history endpoint. */
export interface HistoryFilters {
    owner?: string;
    repo?: string;
    status?: SessionStatus;
    page?: number;
    limit?: number;
}

/** Filters accepted by the findings endpoint. */
export interface FindingsFilters {
    severity?: Severity;
    category?: FindingCategory;
    filePath?: string;
    page?: number;
    limit?: number;
}
