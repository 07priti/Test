export interface RetryOptions {
    maxRetries?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    shouldRetry?: (error: unknown) => boolean;
}

const DEFAULT_OPTIONS: Required<RetryOptions> = {
    maxRetries: 3,
    baseDelayMs: 2000,
    maxDelayMs: 60000,
    shouldRetry: () => true,
};

export async function withRetry<T>(
    fn: () => Promise<T>,
    options: RetryOptions = {}
): Promise<T> {
    const opts = { ...DEFAULT_OPTIONS, ...options };
    let lastError: unknown;

    for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
        try {
            return await fn();
        } catch (error) {
            lastError = error;

            if (attempt === opts.maxRetries || !opts.shouldRetry(error)) {
                throw error;
            }

            const delay = Math.min(
                opts.baseDelayMs * Math.pow(2, attempt) + Math.random() * 1000,
                opts.maxDelayMs
            );
            await sleep(delay);
        }
    }

    throw lastError;
}

export function isRateLimitError(error: unknown): boolean {
    if (error instanceof Error) {
        return error.message.includes('429') || error.message.includes('rate limit');
    }
    return false;
}

export function isTransientError(error: unknown): boolean {
    if (error instanceof Error) {
        const msg = error.message.toLowerCase();
        return (
            msg.includes('timeout') ||
            msg.includes('econnreset') ||
            msg.includes('econnrefused') ||
            msg.includes('503') ||
            msg.includes('502') ||
            msg.includes('500') ||
            isRateLimitError(error)
        );
    }
    return false;
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
