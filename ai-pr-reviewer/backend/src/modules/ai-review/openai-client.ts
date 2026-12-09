import OpenAI from 'openai';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { withRetry, isRateLimitError, isTransientError } from '../../utils/retry.js';
import { logger } from '../../config/logger.js';
import { TokenTracker } from './token-tracker.js';

/**
 * The shape of a JSON schema passed to the OpenAI structured-outputs API.
 * We accept any object that is valid as a `json_schema` definition.
 */
export type ResponseSchema = Record<string, unknown>;

export interface ChatCompletionResult {
    content: string;
    usage: {
        input_tokens: number;
        output_tokens: number;
    };
}

interface OpenAIClientOptions {
    apiKey: string;
    model: string;
    /** Maximum number of retries for transient/rate-limit errors. */
    maxRetries?: number;
    /** Base delay (ms) for exponential backoff. */
    baseDelayMs?: number;
    /** Cap on a single backoff delay (ms). */
    maxDelayMs?: number;
    /** Optional tracker used to accumulate token usage across calls. */
    tokenTracker?: TokenTracker;
}

/**
 * Thin wrapper around the OpenAI SDK v4 that adds:
 *  - Structured outputs support via `response_format: { type: 'json_schema' }`.
 *  - Retry with exponential backoff for transient and rate-limit errors.
 *  - Cumulative token usage tracking.
 */
export class OpenAIClient {
    private readonly client: OpenAI;
    private readonly model: string;
    private readonly maxRetries: number;
    private readonly baseDelayMs: number;
    private readonly maxDelayMs: number;
    private readonly tokenTracker: TokenTracker;

    constructor(options: OpenAIClientOptions) {
        if (!options.apiKey) {
            throw new Error('OpenAIClient requires an apiKey');
        }
        this.client = new OpenAI({ apiKey: options.apiKey });
        this.model = options.model;
        this.maxRetries = options.maxRetries ?? 3;
        this.baseDelayMs = options.baseDelayMs ?? 2000;
        this.maxDelayMs = options.maxDelayMs ?? 60_000;
        this.tokenTracker = options.tokenTracker ?? new TokenTracker();
    }

    /** Returns the underlying cumulative token tracker. */
    getTokenTracker(): TokenTracker {
        return this.tokenTracker;
    }

    /**
     * Performs a chat completion. When `responseSchema` is provided, the call
     * uses OpenAI structured outputs so the response is guaranteed to match
     * the supplied JSON schema.
     */
    async chatCompletion(
        messages: ChatCompletionMessageParam[],
        responseSchema?: ResponseSchema
    ): Promise<ChatCompletionResult> {
        const result = await withRetry(
            () => this.callOnce(messages, responseSchema),
            {
                maxRetries: this.maxRetries,
                baseDelayMs: this.baseDelayMs,
                maxDelayMs: this.maxDelayMs,
                shouldRetry: (error) => isTransientError(error) || isRateLimitError(error),
            }
        );

        this.tokenTracker.addUsage(result.usage.input_tokens, result.usage.output_tokens);
        return result;
    }

    private async callOnce(
        messages: ChatCompletionMessageParam[],
        responseSchema?: ResponseSchema
    ): Promise<ChatCompletionResult> {
        const params: OpenAI.Chat.CompletionCreateParamsNonStreaming = {
            model: this.model,
            messages,
            temperature: 0.2,
        };

        if (responseSchema) {
            params.response_format = {
                type: 'json_schema',
                json_schema: {
                    name: 'review_response',
                    strict: true,
                    schema: responseSchema,
                },
            };
        }

        try {
            const response = await this.client.chat.completions.create(params);
            const message = response.choices[0]?.message;
            const content = message?.content ?? '';
            const usage = {
                input_tokens: response.usage?.prompt_tokens ?? 0,
                output_tokens: response.usage?.completion_tokens ?? 0,
            };

            logger.debug(
                'chat completion completed',
                {
                    model: this.model,
                    inputTokens: usage.input_tokens,
                    outputTokens: usage.output_tokens,
                    structured: Boolean(responseSchema),
                }
            );

            return { content, usage };
        } catch (error) {
            // Log but rethrow so the retry wrapper can decide whether to retry.
            logger.warn(
                'chat completion failed',
                { error: describeError(error), model: this.model }
            );
            throw error;
        }
    }
}

/**
 * Produces a compact, log-friendly description of an unknown error without
 * leaking sensitive request/response bodies.
 */
function describeError(error: unknown): string {
    if (error instanceof Error) {
        return `${error.name}: ${error.message}`;
    }
    return String(error);
}
