import axios, { AxiosError } from 'axios';
import type {
    Finding,
    FindingsFilters,
    HistoryFilters,
    HistoryItem,
    RequirementCheck,
    ReviewDetails,
    TestAssessment,
} from './types';

/**
 * Normalised error thrown by every API function. Callers can inspect
 * `code` (the backend error code) and `status` (HTTP status, if any).
 */
export class ApiError extends Error {
    readonly code: string;
    readonly status?: number;

    constructor(message: string, code: string, status?: number) {
        super(message);
        this.name = 'ApiError';
        this.code = code;
        this.status = status;
    }
}

const api = axios.create({
    baseURL: '/api',
    headers: { 'Content-Type': 'application/json' },
});

/** Extracts a friendly message + code from an unknown thrown value. */
function toApiError(err: unknown): ApiError {
    if (err instanceof AxiosError) {
        const body = err.response?.data as
            | { error?: { code?: string; message?: string } }
            | undefined;
        const code = body?.error?.code ?? 'REQUEST_FAILED';
        const message =
            body?.error?.message ?? err.message ?? 'Request failed';
        return new ApiError(message, code, err.response?.status);
    }
    if (err instanceof ApiError) {
        return err;
    }
    return new ApiError(
        err instanceof Error ? err.message : 'Unexpected error',
        'UNKNOWN'
    );
}

/** POST /reviews — start a new review for the given PR URL. */
export async function startReview(
    prUrl: string
): Promise<{ session_id: string; status: string }> {
    try {
        const { data } = await api.post('/reviews', { pr_url: prUrl });
        return data as { session_id: string; status: string };
    } catch (err) {
        throw toApiError(err);
    }
}

/** GET /reviews/:id — full session details with severity summary. */
export async function getReview(id: string): Promise<ReviewDetails> {
    try {
        const { data } = await api.get(`/reviews/${encodeURIComponent(id)}`);
        return data as ReviewDetails;
    } catch (err) {
        throw toApiError(err);
    }
}

/** GET /reviews/:id/findings — findings list, optionally filtered. */
export async function getFindings(
    id: string,
    filters?: FindingsFilters
): Promise<{ findings: Finding[]; total: number }> {
    try {
        const params: Record<string, string | number> = {};
        if (filters?.severity) params.severity = filters.severity;
        if (filters?.category) params.category = filters.category;
        if (filters?.filePath) params.file_path = filters.filePath;
        if (filters?.page) params.page = filters.page;
        if (filters?.limit) params.limit = filters.limit;

        const { data } = await api.get(`/reviews/${encodeURIComponent(id)}/findings`, {
            params,
        });
        return data as { findings: Finding[]; total: number };
    } catch (err) {
        throw toApiError(err);
    }
}

/** GET /reviews/:id/requirements — requirement verification table. */
export async function getRequirements(
    id: string
): Promise<RequirementCheck[]> {
    try {
        const { data } = await api.get(
            `/reviews/${encodeURIComponent(id)}/requirements`
        );
        return (data.requirements ?? []) as RequirementCheck[];
    } catch (err) {
        throw toApiError(err);
    }
}

/** GET /reviews/:id/test-assessment — test coverage assessment. */
export async function getTestAssessment(
    id: string
): Promise<TestAssessment | null> {
    try {
        const { data } = await api.get(
            `/reviews/${encodeURIComponent(id)}/test-assessment`
        );
        return (data.testAssessment ?? null) as TestAssessment | null;
    } catch (err) {
        throw toApiError(err);
    }
}

/** GET /reviews — paginated review history with optional filters. */
export async function getHistory(
    filters?: HistoryFilters
): Promise<{ sessions: HistoryItem[]; total: number }> {
    try {
        const params: Record<string, string | number> = {};
        if (filters?.owner) params.owner = filters.owner;
        if (filters?.repo) params.repo = filters.repo;
        if (filters?.status) params.status = filters.status;
        if (filters?.page) params.page = filters.page;
        if (filters?.limit) params.limit = filters.limit;

        const { data } = await api.get('/reviews', { params });
        return data as { sessions: HistoryItem[]; total: number };
    } catch (err) {
        throw toApiError(err);
    }
}
