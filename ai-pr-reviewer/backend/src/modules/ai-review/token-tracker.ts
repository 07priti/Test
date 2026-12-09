/**
 * A simple cumulative token usage counter.
 *
 * Node.js is single-threaded, so plain mutable counters are safe here — no
 * locking is required. The tracker is intentionally dependency-free so it can
 * be shared across the OpenAI client and individual pipeline stages.
 */
export class TokenTracker {
    private inputTokens = 0;
    private outputTokens = 0;

    /** Records a single LLM call's token usage. */
    addUsage(input: number, output: number): void {
        if (!Number.isFinite(input) || input < 0) {
            throw new Error('input tokens must be a non-negative finite number');
        }
        if (!Number.isFinite(output) || output < 0) {
            throw new Error('output tokens must be a non-negative finite number');
        }
        this.inputTokens += input;
        this.outputTokens += output;
    }

    /** Returns the cumulative totals since the last {@link reset}. */
    getTotal(): { input: number; output: number } {
        return {
            input: this.inputTokens,
            output: this.outputTokens,
        };
    }

    /** Total tokens (input + output). */
    getGrandTotal(): number {
        return this.inputTokens + this.outputTokens;
    }

    /** Resets all counters back to zero. */
    reset(): void {
        this.inputTokens = 0;
        this.outputTokens = 0;
    }
}
