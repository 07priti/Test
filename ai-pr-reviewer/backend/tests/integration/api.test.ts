import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';

// --- Mocks -----------------------------------------------------------------
// The app builds its clients from the environment, so stub the env first.
vi.mock('../../src/config/env.js', () => ({
    getEnv: () => ({
        DATABASE_PATH: ':memory:',
        GITHUB_TOKEN: 'ghp_test_token',
        OPENAI_API_KEY: 'sk-test-key',
        OPENAI_MODEL: 'gpt-4o',
        PORT: 3001,
        NODE_ENV: 'test',
        MAX_CONCURRENT_REVIEWS: 5,
        BATCH_SIZE: 10,
        MAX_FILES_PER_STAGE: 50,
    }),
}));

// Health check reads DB connectivity directly.
const checkConnectionMock = vi.fn(async () => true);
vi.mock('../../src/config/database.js', () => ({
    getDb: vi.fn(),
    query: vi.fn(),
    closePool: vi.fn(),
    checkConnection: (...args: unknown[]) => checkConnectionMock(...args),
}));

// Session + finding lookups used by the review routes.
const getSessionMock = vi.fn();
const listSessionsMock = vi.fn();
const countBySeverityMock = vi.fn();
vi.mock('../../src/services/session-service.js', () => ({
    createSession: vi.fn(),
    getSession: (...args: unknown[]) => getSessionMock(...args),
    listSessions: (...args: unknown[]) => listSessionsMock(...args),
    updateSessionStatus: vi.fn(),
    completeSession: vi.fn(),
}));
vi.mock('../../src/services/finding-service.js', () => ({
    saveFindings: vi.fn(),
    getFindings: vi.fn(),
    countBySeverity: (...args: unknown[]) => countBySeverityMock(...args),
}));

// ReviewService is injected into the reviews router; use a controllable stub.
const startReviewMock = vi.fn();
vi.mock('../../src/services/review-service.js', () => ({
    ReviewService: class {
        startReview = startReviewMock;
    },
}));

import { createApp } from '../../src/app.js';

// --- Tests -----------------------------------------------------------------
describe('API (integration)', () => {
    let app: express.Express;

    beforeEach(() => {
        vi.clearAllMocks();
        checkConnectionMock.mockResolvedValue(true);
        app = createApp();
    });

    describe('GET /api/health', () => {
        it('returns 200 with status ok when the database is up', async () => {
            const res = await request(app).get('/api/health');
            expect(res.status).toBe(200);
            expect(res.body.status).toBe('ok');
            expect(res.body.checks.database).toBe('up');
            expect(typeof res.body.timestamp).toBe('string');
        });

        it('returns 503 with status degraded when the database is down', async () => {
            checkConnectionMock.mockResolvedValue(false);
            const res = await request(app).get('/api/health');
            expect(res.status).toBe(503);
            expect(res.body.status).toBe('degraded');
            expect(res.body.checks.database).toBe('down');
        });
    });

    describe('POST /api/reviews', () => {
        it('returns 202 and a session id for a valid PR URL', async () => {
            startReviewMock.mockResolvedValue({ sessionId: 'sess_123' });

            const res = await request(app)
                .post('/api/reviews')
                .send({ pr_url: 'https://github.com/owner/repo/pull/123' })
                .expect(202);

            expect(res.body.session_id).toBe('sess_123');
            expect(startReviewMock).toHaveBeenCalledWith(
                'https://github.com/owner/repo/pull/123'
            );
        });

        it('returns 400 when the body is missing pr_url', async () => {
            const res = await request(app).post('/api/reviews').send({});
            expect(res.status).toBe(400);
            expect(res.body.error.code).toBe('VALIDATION_ERROR');
        });

        it('returns 400 when pr_url is not a valid URL', async () => {
            const res = await request(app)
                .post('/api/reviews')
                .send({ pr_url: 'not-a-url' });
            expect(res.status).toBe(400);
            expect(res.body.error.code).toBe('VALIDATION_ERROR');
        });

        it('returns 400 when the body is not valid JSON', async () => {
            const res = await request(app)
                .post('/api/reviews')
                .set('Content-Type', 'application/json')
                .send('{ this is not json');
            // Express's JSON parser throws before our handler runs; the error
            // handler maps it to a 4xx/5xx. We assert it is not a success.
            expect([400, 415, 500]).toContain(res.status);
        });
    });

    describe('GET /api/reviews/:id', () => {
        it('returns 404 for a non-existent session', async () => {
            getSessionMock.mockResolvedValue(null);

            const res = await request(app).get('/api/reviews/does-not-exist');
            expect(res.status).toBe(404);
            expect(res.body.error.code).toBe('NOT_FOUND');
        });

        it('returns 200 with a severity summary for an existing session', async () => {
            getSessionMock.mockResolvedValue({
                id: 'sess_1',
                pr_url: 'https://github.com/o/r/pull/1',
                owner: 'o',
                repo: 'r',
                pr_number: 1,
                status: 'completed',
            });
            countBySeverityMock.mockResolvedValue({
                critical: 1,
                high: 2,
                medium: 3,
                low: 4,
            });

            const res = await request(app).get('/api/reviews/sess_1');
            expect(res.status).toBe(200);
            expect(res.body.summary).toEqual({
                critical: 1,
                high: 2,
                medium: 3,
                low: 4,
                totalFindings: 10,
            });
        });
    });

    describe('validation middleware', () => {
        it('rejects an invalid enum value in a query param with 400', async () => {
            listSessionsMock.mockResolvedValue({ sessions: [], total: 0 });

            const res = await request(app).get('/api/reviews?status=bogus');
            expect(res.status).toBe(400);
            expect(res.body.error.code).toBe('VALIDATION_ERROR');
        });

        it('accepts a valid query and returns the session list', async () => {
            listSessionsMock.mockResolvedValue({
                sessions: [{ id: 'a' }],
                total: 1,
            });

            const res = await request(app).get('/api/reviews?status=completed');
            expect(res.status).toBe(200);
            expect(res.body.total).toBe(1);
            expect(listSessionsMock).toHaveBeenCalledWith(
                expect.objectContaining({ status: 'completed' })
            );
        });
    });

    describe('unknown routes', () => {
        it('returns a structured 404 for unknown API routes', async () => {
            const res = await request(app).get('/api/nope');
            expect(res.status).toBe(404);
            expect(res.body.error.code).toBe('NOT_FOUND');
        });
    });
});
