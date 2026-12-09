import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { PrAccessError, OpenAiError } from '../modules/errors.js';

export interface ApiError {
    code: string;
    message: string;
    details?: Record<string, unknown>;
}

/**
 * Maps an upstream OpenAI HTTP status to the most appropriate client-facing
 * status. Authentication problems are 401, quota/billing/rate-limit problems
 * are surfaced as 429, and anything else is a bad request from our side's
 * perspective (the model call could not be completed).
 */
function openAiStatus(status: number | undefined): number {
    if (status === 401 || status === 403) return 401;
    if (status === 402 || status === 429) return 429;
    return 400;
}

export function errorHandler(
    err: Error,
    _req: Request,
    res: Response,
    _next: NextFunction
): void {
    if (err instanceof ZodError) {
        res.status(400).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Request validation failed',
                details: err.flatten(),
            },
        });
        return;
    }

    // PR could not be accessed (missing, private, no permission, rate-limited).
    if (err instanceof PrAccessError) {
        res.status(400).json({
            error: {
                code: err.code,
                message: err.message,
            },
        });
        return;
    }

    // The AI provider rejected the request (bad key, quota, rate limit, ...).
    if (err instanceof OpenAiError) {
        res.status(openAiStatus(err.status)).json({
            error: {
                code: err.code,
                message: err.message,
            },
        });
        return;
    }

    const apiError = (err as { apiError?: ApiError }).apiError;
    if (apiError) {
        const status = (err as { statusCode?: number }).statusCode ?? 500;
        res.status(status).json({ error: apiError });
        return;
    }

    logger.error('Unhandled error', { error: err.message, stack: err.stack });
    res.status(500).json({
        error: {
            code: 'INTERNAL_ERROR',
            message: 'An unexpected error occurred',
        },
    });
}

export class HttpError extends Error {
    constructor(
        public readonly statusCode: number,
        public readonly apiError: ApiError
    ) {
        super(apiError.message);
    }
}

/**
 * Wraps an async route handler so that any rejected promise is forwarded to
 * Express's error middleware via `next(err)`. Express 4 only forwards errors
 * thrown synchronously from a handler; without this wrapper, rejections from
 * `async` handlers become unhandled promise rejections and the request hangs.
 */
export function asyncHandler(
    fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): (req: Request, res: Response, next: NextFunction) => void {
    return (req, res, next) => {
        fn(req, res, next).catch(next);
    };
}

export function badRequest(message: string, details?: Record<string, unknown>): HttpError {
    return new HttpError(400, { code: 'BAD_REQUEST', message, details });
}

export function notFound(message: string): HttpError {
    return new HttpError(404, { code: 'NOT_FOUND', message });
}

export function rateLimited(message: string): HttpError {
    return new HttpError(429, { code: 'RATE_LIMITED', message });
}
