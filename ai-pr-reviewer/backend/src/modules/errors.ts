/**
 * Domain-specific error types thrown by the review pipeline. These carry a
 * stable `code` and a human-readable `message` (the actual underlying reason)
 * so the HTTP layer can surface them as precise 4xx responses instead of a
 * generic 500.
 */

/**
 * Thrown when the GitHub API cannot be used to access the requested pull
 * request — e.g. the PR does not exist, the repository is private/inaccessible,
 * or the token lacks permission. The message contains the real reason from the
 * GitHub API.
 */
export class PrAccessError extends Error {
    public readonly code = 'PR_ACCESS_ERROR';

    constructor(message: string) {
        super(message);
        this.name = 'PrAccessError';
    }
}

/**
 * Thrown when the OpenAI API rejects a request — e.g. an invalid/placeholder
 * API key (401), insufficient quota or billing issues (402/429), or a model
 * that is unavailable. The message contains the real reason from OpenAI.
 */
export class OpenAiError extends Error {
    public readonly code = 'OPENAI_ERROR';

    /** The upstream HTTP status returned by OpenAI, when known. */
    public readonly status?: number;

    constructor(message: string, status?: number) {
        super(message);
        this.name = 'OpenAiError';
        this.status = status;
    }
}
