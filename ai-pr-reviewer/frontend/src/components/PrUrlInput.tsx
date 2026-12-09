import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { startReview, ApiError } from '../services/api';

/** Matches https://github.com/{owner}/{repo}/pull/{number}. */
const GITHUB_PR_URL =
    /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/;

interface PrUrlInputProps {
    /** Optional callback invoked after a review is successfully started. */
    onStarted?: (sessionId: string) => void;
}

export default function PrUrlInput({ onStarted }: PrUrlInputProps) {
    const navigate = useNavigate();
    const [url, setUrl] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const trimmed = url.trim();
    const isValid = useMemo(() => GITHUB_PR_URL.test(trimmed), [trimmed]);
    const showFormatError = trimmed.length > 0 && !isValid;

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!isValid || submitting) return;

        setSubmitting(true);
        setError(null);
        try {
            const { session_id } = await startReview(trimmed);
            onStarted?.(session_id);
            navigate(`/review/${session_id}`);
        } catch (err) {
            const message =
                err instanceof ApiError ? err.message : 'Failed to start review.';
            setError(message);
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <form onSubmit={handleSubmit} className="w-full">
            <label
                htmlFor="pr-url"
                className="mb-2 block text-sm font-medium text-slate-700"
            >
                GitHub Pull Request URL
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                    <input
                        id="pr-url"
                        type="text"
                        inputMode="url"
                        value={url}
                        onChange={(e) => {
                            setUrl(e.target.value);
                            if (showFormatError) setError(null);
                        }}
                        placeholder="https://github.com/owner/repo/pull/123"
                        aria-invalid={showFormatError}
                        className={`w-full rounded-lg border px-4 py-3 text-sm shadow-sm transition focus:outline-none focus:ring-2 ${showFormatError
                                ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                                : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
                            }`}
                    />
                </div>
                <button
                    type="submit"
                    disabled={!isValid || submitting}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-300 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                    {submitting ? (
                        <>
                            <Spinner />
                            Starting…
                        </>
                    ) : (
                        'Start Review'
                    )}
                </button>
            </div>

            {showFormatError && (
                <p className="mt-2 text-sm text-red-600">
                    That doesn&apos;t look like a valid GitHub PR URL. Expected format:{' '}
                    <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">
                        https://github.com/owner/repo/pull/123
                    </code>
                </p>
            )}
            {error && (
                <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                    {error}
                </p>
            )}
        </form>
    );
}

function Spinner() {
    return (
        <svg
            className="h-4 w-4 animate-spin"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
        >
            <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
            />
            <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            />
        </svg>
    );
}
