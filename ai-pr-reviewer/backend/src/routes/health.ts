import { Router } from 'express';
import { checkConnection } from '../config/database.js';

/**
 * Builds the health-check router.
 */
export function createHealthRouter(): Router {
    const router = Router();

    // GET / — report overall service and database health.
    router.get('/', async (_req, res) => {
        const dbConnected = await checkConnection();
        const healthy = dbConnected;

        res.status(healthy ? 200 : 503).json({
            status: healthy ? 'ok' : 'degraded',
            timestamp: new Date().toISOString(),
            checks: {
                database: dbConnected ? 'up' : 'down',
            },
        });
    });

    return router;
}
