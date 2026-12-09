import { Router } from 'express';
import { z } from 'zod';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { notFound, badRequest, asyncHandler } from '../middleware/error-handler.js';
import type { ReviewService } from '../services/review-service.js';
import { getSession, listSessions } from '../services/session-service.js';
import { countBySeverity } from '../services/finding-service.js';
import { parsePrUrl } from '../modules/pull-requests/url-parser.js';

const startReviewSchema = z.object({
    pr_url: z.string().url(),
});

const listQuerySchema = z.object({
    owner: z.string().optional(),
    repo: z.string().optional(),
    status: z.enum(['pending', 'in_progress', 'completed', 'failed']).optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
});

/**
 * Builds the reviews router. The {@link ReviewService} is injected so that
 * the router remains decoupled from concrete client construction.
 */
export function createReviewsRouter(reviewService: ReviewService): Router {
    const router = Router();

    // POST / — start a new review.
    router.post(
        '/',
        validateBody(startReviewSchema),
        asyncHandler(async (req, res) => {
            const { pr_url } = req.body as z.infer<typeof startReviewSchema>;

            // Validate the GitHub PR format up front so malformed URLs return a
            // 400 instead of surfacing as an internal error later in the pipeline.
            try {
                parsePrUrl(pr_url);
            } catch (error) {
                throw badRequest(error instanceof Error ? error.message : 'Invalid PR URL');
            }

            const { sessionId } = await reviewService.startReview(pr_url);
            res.status(202).json({ session_id: sessionId });
        })
    );

    // GET / — list sessions with optional filters.
    router.get(
        '/',
        validateQuery(listQuerySchema),
        asyncHandler(async (req, res) => {
            const query = req.query as unknown as z.infer<typeof listQuerySchema>;
            const { sessions, total } = await listSessions({
                owner: query.owner,
                repo: query.repo,
                status: query.status,
                page: query.page,
                limit: query.limit,
            });
            res.json({ sessions, total });
        })
    );

    // GET /:sessionId — session details with a severity summary.
    router.get(
        '/:sessionId',
        asyncHandler(async (req, res) => {
            const { sessionId } = req.params;
            const session = await getSession(sessionId);
            if (!session) {
                throw notFound(`Session ${sessionId} not found`);
            }

            const severityCounts = await countBySeverity(sessionId);

            res.json({
                session,
                summary: {
                    critical: severityCounts.critical,
                    high: severityCounts.high,
                    medium: severityCounts.medium,
                    low: severityCounts.low,
                    totalFindings:
                        severityCounts.critical +
                        severityCounts.high +
                        severityCounts.medium +
                        severityCounts.low,
                },
            });
        })
    );

    return router;
}
