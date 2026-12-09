export function chunk<T>(items: T[], size: number): T[][] {
    if (size <= 0) throw new Error('Batch size must be positive');
    const batches: T[][] = [];
    for (let i = 0; i < items.length; i += size) {
        batches.push(items.slice(i, i + size));
    }
    return batches;
}

export async function processInBatches<T, R>(
    items: T[],
    batchSize: number,
    processor: (batch: T[], index: number) => Promise<R>,
    onProgress?: (completed: number, total: number) => void
): Promise<R[]> {
    const batches = chunk(items, batchSize);
    const results: R[] = [];

    for (let i = 0; i < batches.length; i++) {
        const result = await processor(batches[i], i);
        results.push(result);
        onProgress?.(Math.min((i + 1) * batchSize, items.length), items.length);
    }

    return results;
}
