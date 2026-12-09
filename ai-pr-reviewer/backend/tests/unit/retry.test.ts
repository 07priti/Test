import { describe, it, expect, vi, afterEach } from 'vitest';
import {
    withRetry,
    isTransientError,
    isRateLimitError,
} from '../../src/utils/retry.js';

afterEach(() => {
    vi.useRealTimers();
});

describe('withRetry', () => {
    it('returns the result on first success without retrying', async () => {
        const fn = vi.fn().mockResolvedValue('ok');
        const result = await withRetry(fn, { baseDelayMs: 1 });
        expect(result).toBe('ok');
        expect(fn).toHaveBeenCalledTimes(1);
    });

    it('retries on a transient error and then succeeds', async () => {
        const fn = vi
            .fn()
            .mockRejectedValueOnce(new Error('ECONNRESET'))
            .mockResolvedValueOnce('recovered');

        const result = await withRetry(fn, { maxRetries: 3, baseDelayMs: 1 });
        expect(result).toBe('recovered');
        expect(fn).toHaveBeenCalledTimes(2);
    });

    it('throws after exceeding max retries', async () => {
        const fn = vi.fn().mockRejectedValue(new Error('503 Service Unavailable'));

        await expect(
            withRetry(fn, { maxRetries: 2, baseDelayMs: 1 })
        ).rejects.toThrow('503 Service Unavailable');

        // Initial attempt + 2 retries.
        expect(fn).toHaveBeenCalledTimes(3);
    });

    it('does not retry non-transient errors when shouldRetry filters them', async () => {
        const fn = vi.fn().mockRejectedValue(new Error('404 Not Found'));

        await expect(
            withRetry(fn, {
                maxRetries: 3,
                baseDelayMs: 1,
                shouldRetry: (err) => isTransientError(err),
            })
        ).rejects.toThrow('404 Not Found');

        expect(fn).toHaveBeenCalledTimes(1);
    });

    it('honours a custom shouldRetry predicate that always retries', async () => {
        const fn = vi
            .fn()
            .mockRejectedValueOnce(new Error('anything'))
            .mockResolvedValueOnce('done');

        const result = await withRetry(fn, {
            maxRetries: 3,
            baseDelayMs: 1,
            shouldRetry: () => true,
        });
        expect(result).toBe('done');
        expect(fn).toHaveBeenCalledTimes(2);
    });

    it('increases the backoff delay between attempts', async () => {
        vi.useFakeTimers();
        const sleepSpy = vi.spyOn(globalThis, 'setTimeout');

        const fn = vi
            .fn()
            .mockRejectedValueOnce(new Error('timeout'))
            .mockRejectedValueOnce(new Error('timeout'))
            .mockResolvedValueOnce('finally');

        const promise = withRetry(fn, { maxRetries: 3, baseDelayMs: 100 });

        // Advance timers until the promise settles.
        await vi.runAllTimersAsync();
        await expect(promise).resolves.toBe('finally');

        // Collect the delays passed to setTimeout for the sleep calls.
        const delays = sleepSpy.mock.calls
            .map((call) => call[1])
            .filter((d): d is number => typeof d === 'number' && d > 0);

        expect(delays.length).toBeGreaterThanOrEqual(2);
        // The second delay should be larger than the first (exponential growth).
        expect(delays[1]).toBeGreaterThan(delays[0]);
    });

    it('caps the delay at maxDelayMs', async () => {
        vi.useFakeTimers();
        const sleepSpy = vi.spyOn(globalThis, 'setTimeout');

        const fn = vi
            .fn()
            .mockRejectedValueOnce(new Error('timeout'))
            .mockRejectedValueOnce(new Error('timeout'))
            .mockRejectedValueOnce(new Error('timeout'))
            .mockResolvedValueOnce('done');

        const promise = withRetry(fn, {
            maxRetries: 3,
            baseDelayMs: 1000,
            maxDelayMs: 1500,
        });

        await vi.runAllTimersAsync();
        await expect(promise).resolves.toBe('done');

        const delays = sleepSpy.mock.calls
            .map((call) => call[1])
            .filter((d): d is number => typeof d === 'number' && d > 0);

        // No delay should exceed the cap (plus jitter of up to 1000ms is added
        // before capping, so all values must be <= maxDelayMs).
        for (const d of delays) {
            expect(d).toBeLessThanOrEqual(1500);
        }
    });
});

describe('isTransientError', () => {
    it('detects timeout errors', () => {
        expect(isTransientError(new Error('Request timeout'))).toBe(true);
    });

    it('detects connection reset errors', () => {
        expect(isTransientError(new Error('read ECONNRESET'))).toBe(true);
    });

    it('detects 5xx server errors', () => {
        expect(isTransientError(new Error('502 Bad Gateway'))).toBe(true);
        expect(isTransientError(new Error('503 Service Unavailable'))).toBe(true);
    });

    it('does not treat client errors as transient', () => {
        expect(isTransientError(new Error('404 Not Found'))).toBe(false);
    });

    it('returns false for non-Error values', () => {
        expect(isTransientError('boom')).toBe(false);
        expect(isTransientError(null)).toBe(false);
    });
});

describe('isRateLimitError', () => {
    it('detects 429 messages', () => {
        expect(isRateLimitError(new Error('HTTP 429 Too Many Requests'))).toBe(true);
    });

    it('detects "rate limit" messages', () => {
        expect(isRateLimitError(new Error('You have exceeded your rate limit'))).toBe(
            true
        );
    });

    it('returns false for other errors', () => {
        expect(isRateLimitError(new Error('something else'))).toBe(false);
    });
});
