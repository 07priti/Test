import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createApp } from './app.js';
import { getEnv } from './config/env.js';
import { closePool } from './config/database.js';
import { logger } from './config/logger.js';

// Load .env from the backend root (two levels up from src/) so the app works
// regardless of the current working directory it is launched from.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const env = getEnv();
const app = createApp();

const server = app.listen(env.PORT, () => {
    logger.info(
        'AI PR Reviewer backend started',
        { port: env.PORT, nodeEnv: env.NODE_ENV }
    );
});

/**
 * Gracefully shuts down the server and database pool. Ensured to run only
 * once even if multiple termination signals are received.
 */
let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;

    logger.info('shutting down', { signal });

    server.close(async () => {
        try {
            await closePool();
            logger.info('database pool closed');
            process.exit(0);
        } catch (error) {
            logger.error('error during shutdown', { error: String(error) });
            process.exit(1);
        }
    });

    // Force-exit if connections refuse to drain within 10 seconds.
    setTimeout(() => {
        logger.error('forced shutdown after timeout');
        process.exit(1);
    }, 10_000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
