import { query } from '../config/database.js';
import type { Verdict } from '../modules/ai-review/types.js';

/**
 * A row in the `review_sessions` table.
 */
export interface ReviewSession {
    id: string;
    pr_url: string;
    owner: string;
    repo: string;
    pr_number: number;
    pr_title: string | null;
    base_branch: string | null;
    head_branch: string | null;
    status: 'pending' | 'in_progress' | 'completed' | 'failed';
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
    created_at: Date;
    completed_at: Date | null;
}

/**
 * Data required to create a new review session.
 */
export interface CreateSessionData {
    prUrl: string;
    owner: string;
    repo: string;
    prNumber: number;
}

/**
 * Filters for {@link listSessions}.
 */
export interface ListSessionsFilters {
    owner?: string;
    repo?: string;
    status?: string;
    page?: number;
    limit?: number;
}

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/**
 * Inserts a new review session with status `pending` and returns its id.
 */
export async function createSession(data: CreateSessionData): Promise<string> {
    const result = await query(
        `INSERT INTO review_sessions (pr_url, owner, repo, pr_number, status)
         VALUES ($1, $2, $3, $4, 'pending')
         RETURNING id`,
        [data.prUrl, data.owner, data.repo, data.prNumber]
    );
    return result.rows[0].id as string;
}

/**
 * Fetches a single session by id, or `null` if it does not exist.
 */
export async function getSession(id: string): Promise<ReviewSession | null> {
    const result = await query(
        'SELECT * FROM review_sessions WHERE id = $1',
        [id]
    );
    return (result.rows[0] as unknown as ReviewSession) ?? null;
}

/**
 * Updates the status of a session, optionally applying additional field
 * updates (e.g. an error message when the status becomes `failed`).
 */
export async function updateSessionStatus(
    id: string,
    status: ReviewSession['status'],
    extra?: Partial<
        Pick<
            ReviewSession,
            | 'error_message'
            | 'verdict'
            | 'total_files_changed'
            | 'pr_title'
            | 'base_branch'
            | 'head_branch'
        >
    >
): Promise<void> {
    // Parameter order must match placeholder order in the generated SQL:
    // all SET values first (in the order their `?` appear), then the WHERE id.
    const sets: string[] = ['status = ?'];
    const setParams: unknown[] = [status];

    if (extra) {
        const fields: Array<[keyof typeof extra, string]> = [
            ['error_message', 'error_message'],
            ['verdict', 'verdict'],
            ['total_files_changed', 'total_files_changed'],
            ['pr_title', 'pr_title'],
            ['base_branch', 'base_branch'],
            ['head_branch', 'head_branch'],
        ];
        for (const [key, column] of fields) {
            if (extra[key] !== undefined) {
                setParams.push(extra[key]);
                sets.push(`${column} = ?`);
            }
        }
    }

    // Mark completion time whenever the session reaches a terminal state.
    if (status === 'completed' || status === 'failed') {
        sets.push("completed_at = datetime('now')");
    }

    // SET values first, then the WHERE id (matching placeholder order).
    await query(`UPDATE review_sessions SET ${sets.join(', ')} WHERE id = ?`, [...setParams, id]);
}

/**
 * Lists sessions with optional filtering and pagination.
 */
export async function listSessions(
    filters: ListSessionsFilters
): Promise<{ sessions: ReviewSession[]; total: number }> {
    const where: string[] = [];
    const params: unknown[] = [];

    if (filters.owner) {
        params.push(filters.owner);
        where.push('owner = ?');
    }
    if (filters.repo) {
        params.push(filters.repo);
        where.push('repo = ?');
    }
    if (filters.status) {
        params.push(filters.status);
        where.push('status = ?');
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const page = Math.max(1, filters.page ?? DEFAULT_PAGE);
    const limit = Math.min(MAX_LIMIT, Math.max(1, filters.limit ?? DEFAULT_LIMIT));
    const offset = (page - 1) * limit;

    const countResult = await query<{ total: number }>(
        `SELECT COUNT(*) AS total FROM review_sessions ${whereClause}`,
        params
    );
    const total = countResult.rows[0].total as number;

    params.push(limit, offset);
    const listResult = await query(
        `SELECT * FROM review_sessions ${whereClause}
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`,
        params
    );

    return { sessions: listResult.rows as unknown as ReviewSession[], total };
}

/**
 * Finalises a session with its computed results and marks it `completed`.
 */
export async function completeSession(
    id: string,
    results: {
        verdict: Verdict;
        totalFilesChanged: number;
        totalFindings: number;
        criticalCount: number;
        highCount: number;
        mediumCount: number;
        lowCount: number;
        tokenUsageInput: number;
        tokenUsageOutput: number;
        prTitle?: string;
        baseBranch?: string;
        headBranch?: string;
    }
): Promise<void> {
    await query(
        `UPDATE review_sessions
         SET status = 'completed',
             verdict = $2,
             total_files_changed = $3,
             total_findings = $4,
             critical_count = $5,
             high_count = $6,
             medium_count = $7,
             low_count = $8,
             token_usage_input = $9,
             token_usage_output = $10,
             pr_title = COALESCE($11, pr_title),
             base_branch = COALESCE($12, base_branch),
             head_branch = COALESCE($13, head_branch),
             completed_at = datetime('now')
         WHERE id = $1`,
        [
            id,
            results.verdict,
            results.totalFilesChanged,
            results.totalFindings,
            results.criticalCount,
            results.highCount,
            results.mediumCount,
            results.lowCount,
            results.tokenUsageInput,
            results.tokenUsageOutput,
            results.prTitle ?? null,
            results.baseBranch ?? null,
            results.headBranch ?? null,
        ]
    );
}
