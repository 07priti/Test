import { describe, it, expect, vi } from 'vitest';
import { chunk, processInBatches } from '../../src/utils/batch.js';

describe('chunk', () => {
    it('splits an array into exact multiples', () => {
        const result = chunk([1, 2, 3, 4, 5, 6], 3);
        expect(result).toEqual([
            [1, 2, 3],
            [4, 5, 6],
        ]);
    });

    it('handles a remainder in the final batch', () => {
        const result = chunk([1, 2, 3, 4, 5], 2);
        expect(result).toEqual([
            [1, 2],
            [3, 4],
            [5],
        ]);
    });

    it('returns an empty array for an empty input', () => {
        expect(chunk([], 5)).toEqual([]);
    });

    it('returns a single batch when items are fewer than size', () => {
        const result = chunk([1, 2], 10);
        expect(result).toEqual([[1, 2]]);
    });

    it('returns one item per batch when size is 1', () => {
        const result = chunk(['a', 'b', 'c'], 1);
        expect(result).toEqual([['a'], ['b'], ['c']]);
    });

    it('throws when the batch size is not positive', () => {
        expect(() => chunk([1, 2, 3], 0)).toThrow(/positive/i);
        expect(() => chunk([1, 2, 3], -1)).toThrow(/positive/i);
    });
});

describe('processInBatches', () => {
    it('calls the processor once per batch with the correct index', async () => {
        const processor = vi.fn(async (batch: number[]) => batch.reduce((a, b) => a + b, 0));

        const results = await processInBatches([1, 2, 3, 4, 5], 2, processor);

        expect(processor).toHaveBeenCalledTimes(3);
        expect(processor.mock.calls[0]).toEqual([[1, 2], 0]);
        expect(processor.mock.calls[1]).toEqual([[3, 4], 1]);
        expect(processor.mock.calls[2]).toEqual([[5], 2]);
        expect(results).toEqual([3, 7, 5]);
    });

    it('reports progress after each batch', async () => {
        const onProgress = vi.fn();
        const processor = vi.fn(async () => 'ok');

        await processInBatches([1, 2, 3, 4, 5], 2, processor, onProgress);

        expect(onProgress).toHaveBeenCalledTimes(3);
        expect(onProgress).toHaveBeenNthCalledWith(1, 2, 5);
        expect(onProgress).toHaveBeenNthCalledWith(2, 4, 5);
        expect(onProgress).toHaveBeenNthCalledWith(3, 5, 5);
    });

    it('returns an empty result set for empty input', async () => {
        const processor = vi.fn(async () => 'ok');
        const results = await processInBatches([], 5, processor);
        expect(results).toEqual([]);
        expect(processor).not.toHaveBeenCalled();
    });

    it('propagates errors thrown by the processor', async () => {
        const processor = vi.fn(async () => {
            throw new Error('processor failed');
        });

        await expect(processInBatches([1, 2, 3], 2, processor)).rejects.toThrow(
            'processor failed'
        );
    });
});
