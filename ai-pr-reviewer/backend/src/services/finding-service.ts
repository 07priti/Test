import { query } from '../config/database.js';
import type { Finding, Severity } from '../modules/ai-review/types.js';

/**
 * A row in the `findings` table.
 */
export interface FindingRow {
    id: string;
    session_id: string;
    severity: Severity;
    category: string;
    title: string;
    file_path: string;
    line_start: number | null;
    line_end: number | null;
    description: string;
    why_it_matters: string;
    trigger_scenario: string | null;
    suggested_fix: string | null;
    code_evidence: string | null;
    verification_status: 'confirmed' | 'unverified';
    stage: string;
    created_at: Date;
}

/**
 * Filters for {@link getFindings}.
 */
export interface FindingsFilters {
    severity?: Severity;
    category?: string;
    filePath?: string;
    page?: number;
    limit?: number;
}

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

/**
 * Persists a batch of findings for a session. Existing findings for the same
 * session are removed first so that re-running a review is idempotent.
 */
export async function saveFindings(
    sessionId: string,
    findings: Finding[]
): Promise<void> {
    if (findings.length === 0) {
        await query('DELETE FROM findings WHERE session_id = $1', [sessionId]);
        return;
    }

    // Clear any previous findings for this session.
    await query('DELETE FROM findings WHERE session_id = $1', [sessionId]);

    const insertSql = `INSERT INTO findings
        (session_id, severity, category, title, file_path, line_start, line_end,
         description, why_it_matters, trigger_scenario, suggested_fix,
         code_evidence, verification_status, stage)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`;

    for (const finding of findings) {
        await query(insertSql, [
            sessionId,
            finding.severity,
            finding.category,
            finding.title,
            finding.file_path,
            finding.line_start ?? null,
            finding.line_end ?? null,
            finding.description,
            finding.why_it_matters,
            finding.trigger_scenario ?? null,
            finding.suggested_fix ?? null,
            finding.code_evidence ?? null,
            finding.verification_status,
            finding.stage,
        ]);
    }
}

/**
 * Retrieves findings for a session with optional filtering and pagination.
 */
export async function getFindings(
    sessionId: string,
    filters: FindingsFilters
): Promise<{ findings: FindingRow[]; total: number }> {
    const where: string[] = ['session_id = ?'];
    const params: unknown[] = [sessionId];

    if (filters.severity) {
        params.push(filters.severity);
        where.push('severity = ?');
    }
    if (filters.category) {
        params.push(filters.category);
        where.push('category = ?');
    }
    if (filters.filePath) {
        params.push(filters.filePath);
        where.push('file_path = ?');
    }

    const whereClause = `WHERE ${where.join(' AND ')}`;

    const countResult = await query<{ total: number }>(
        `SELECT COUNT(*) AS total FROM findings ${whereClause}`,
        params
    );
    const total = countResult.rows[0].total as number;

    const page = Math.max(1, filters.page ?? DEFAULT_PAGE);
    const limit = Math.min(MAX_LIMIT, Math.max(1, filters.limit ?? DEFAULT_LIMIT));
    const offset = (page - 1) * limit;

    params.push(limit, offset);
    const listResult = await query(
        `SELECT * FROM findings ${whereClause}
         ORDER BY
             CASE severity
                 WHEN 'critical' THEN 0
                 WHEN 'high' THEN 1
                 WHEN 'medium' THEN 2
                 ELSE 3
             END,
             created_at ASC
         LIMIT ? OFFSET ?`,
        params
    );

    return { findings: listResult.rows as unknown as FindingRow[], total };
}

/**
 * Returns the number of findings per severity level for a session.
 */
export async function countBySeverity(
    sessionId: string
): Promise<{ critical: number; high: number; medium: number; low: number }> {
    const result = await query(
        `SELECT
             COALESCE(SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END), 0) AS critical,
             COALESCE(SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END), 0) AS high,
             COALESCE(SUM(CASE WHEN severity = 'medium' THEN 1 ELSE 0 END), 0) AS medium,
             COALESCE(SUM(CASE WHEN severity = 'low' THEN 1 ELSE 0 END), 0) AS low
         FROM findings
         WHERE session_id = ?`,
        [sessionId]
    );
    const row = result.rows[0];
    return {
        critical: row.critical as number,
        high: row.high as number,
        medium: row.medium as number,
        low: row.low as number,
    };
}
