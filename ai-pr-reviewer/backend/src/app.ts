import express from 'express';
import { getEnv } from './config/env.js';
import { requestLogger } from './middleware/request-logger.js';
import { errorHandler } from './middleware/error-handler.js';
import { GithubClient } from './modules/github/github-client.js';
import { OpenAIClient } from './modules/ai-review/openai-client.js';
import { ReviewService } from './services/review-service.js';
import { createReviewsRouter } from './routes/reviews.js';
import { createFindingsRouter } from './routes/findings.js';
import { createHealthRouter } from './routes/health.js';

/**
 * Builds and configures the Express application. Clients are constructed here
 * from the environment so that the app is self-contained; tests may construct
 * their own instances if they need to inject mocks.
 */
export function createApp(): express.Express {
    const env = getEnv();

    const github = new GithubClient(env.GITHUB_TOKEN);
    const openai = new OpenAIClient({
        apiKey: env.OPENAI_API_KEY,
        model: env.OPENAI_MODEL,
    });
    const reviewService = new ReviewService(github, openai);

    const app = express();

    // Middleware.
    app.use(requestLogger);
    app.use(express.json());

    // Routes.
    app.use('/api/reviews', createReviewsRouter(reviewService));
    app.use('/api/reviews', createFindingsRouter());
    app.use('/api/health', createHealthRouter());

    // 404 fallback for unknown API routes.
    app.use((req, res) => {
        res.status(404).json({
            error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.path} not found` },
        });
    });

    // Error handler must be registered last.
    app.use(errorHandler);

    return app;
}
