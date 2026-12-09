import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/database.js';
import { validateQuery } from '../middleware/validate.js';
import { notFound, asyncHandler } from '../middleware/error-handler.js';
import { getFindings } from '../services/finding-service.js';
import { getSession } from '../services/session-service.js';
import type { Severity } from '../modules/ai-review/types.js';

const findingsQuerySchema = z.object({
    severity: z.enum(['critical', 'high', 'medium', 'low']).optional(),
    category: z.string().optional(),
    file_path: z.string().optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(200).default(50),
});

/**
 * Builds the findings router. Routes are scoped to a session via the
 * `:sessionId` path parameter and mounted under `/api/reviews`.
 */
export function createFindingsRouter(): Router {
    const router = Router();

    // GET /:sessionId/findings — list findings with optional filters.
    router.get(
        '/:sessionId/findings',
        validateQuery(findingsQuerySchema),
        asyncHandler(async (req, res) => {
            const { sessionId } = req.params;
            const session = await getSession(sessionId);
            if (!session) {
                throw notFound(`Session ${sessionId} not found`);
            }

            const q = req.query as unknown as z.infer<typeof findingsQuerySchema>;
            const { findings, total } = await getFindings(sessionId, {
                severity: q.severity as Severity | undefined,
                category: q.category,
                filePath: q.file_path,
                page: q.page,
                limit: q.limit,
            });

            res.json({ findings, total });
        })
    );

    // GET /:sessionId/requirements — requirement check results.
    router.get(
        '/:sessionId/requirements',
        asyncHandler(async (req, res) => {
            const { sessionId } = req.params;
            const session = await getSession(sessionId);
            if (!session) {
                throw notFound(`Session ${sessionId} not found`);
            }

            const result = await query(
                `SELECT id, requirement_text, status, evidence, file_path, notes
                 FROM requirement_checks
                 WHERE session_id = $1`,
                [sessionId]
            );
            res.json({ requirements: result.rows });
        })
    );

    // GET /:sessionId/test-assessment — test coverage assessment.
    router.get(
        '/:sessionId/test-assessment',
        asyncHandler(async (req, res) => {
            const { sessionId } = req.params;
            const session = await getSession(sessionId);
            if (!session) {
                throw notFound(`Session ${sessionId} not found`);
            }

            const result = await query(
                `SELECT tests_reviewed, tests_executed, tests_passed, tests_failed,
                    missing_scenarios, unexecuted_reasons, summary
             FROM test_assessments
             WHERE session_id = $1`,
                [sessionId]
            );

            if (result.rows.length === 0) {
                res.json({ testAssessment: null });
                return;
            }

            const row = result.rows[0];
            res.json({
                testAssessment: {
                    ...row,
                    missing_scenarios: parseJson(row.missing_scenarios),
                    unexecuted_reasons: parseJson(row.unexecuted_reasons),
                },
            });
        })
    );

    return router;
}

/**
 * Safely parses a JSONB column value that may already be an object or a
 * JSON string.
 */
function parseJson(value: unknown): unknown {
    if (value === null || value === undefined) return [];
    if (typeof value === 'object') return value;
    try {
        return JSON.parse(String(value));
    } catch {
        return [];
    }
}
