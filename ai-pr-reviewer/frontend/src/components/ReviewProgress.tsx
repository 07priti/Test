import { useEffect, useRef, useState } from 'react';
import { getReview, ApiError } from '../services/api';
import type { ReviewSession } from '../services/types';

const POLL_INTERVAL_MS = 3000;

/** Ordered pipeline stages used to render the progress indicators. */
const STAGES = [
    'Requirement Analysis',
    'Changed File Analysis',
    'Dependency Analysis',
    'Breaking Change Analysis',
    'Bug Detection',
    'Security Analysis',
    'Test Coverage Analysis',
    'Final Deduplication',
] as const;

interface ReviewProgressProps {
    sessionId: string;
}

export default function ReviewProgress({ sessionId }: ReviewProgressProps) {
    const [session, setSession] = useState<ReviewSession | null>(null);
    const [error, setError] = useState<string | null>(null);
    const timerRef = useRef<number | null>(null);

    useEffect(() => {
        let cancelled = false;

        async function poll() {
            try {
                const details = await getReview(sessionId);
                if (cancelled) return;
                setSession(details.session);

                const status = details.session.status;
                if (status === 'completed' || status === 'failed') {
                    // Terminal state — stop polling.
                    if (timerRef.current !== null) {
                        window.clearTimeout(timerRef.current);
                        timerRef.current = null;
                    }
                    return;
                }
                timerRef.current = window.setTimeout(poll, POLL_INTERVAL_MS);
            } catch (err) {
                if (cancelled) return;
                const message =
                    err instanceof ApiError ? err.message : 'Failed to load review status.';
                setError(message);
                if (timerRef.current !== null) {
                    window.clearTimeout(timerRef.current);
                    timerRef.current = null;
                }
            }
        }

        poll();

        return () => {
            cancelled = true;
            if (timerRef.current !== null) {
                window.clearTimeout(timerRef.current);
                timerRef.current = null;
            }
        };
    }, [sessionId]);

    const status = session?.status ?? 'pending';
    const isTerminal = status === 'completed' || status === 'failed';
    const progressPct = isTerminal ? 100 : 45;

    return (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-800">
                    {isTerminal ? 'Review Finished' : 'Reviewing Pull Request…'}
                </h2>
                <StatusPill status={status} />
            </div>

            {/* Progress bar */}
            <div className="mb-6 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                    className={`h-full rounded-full transition-all duration-700 ${status === 'failed'
                            ? 'bg-red-500'
                            : status === 'completed'
                                ? 'bg-green-500'
                                : 'animate-pulse bg-indigo-500'
                        }`}
                    style={{ width: `${progressPct}%` }}
                />
            </div>

            {/* Stage indicators */}
            <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {STAGES.map((stage, i) => {
                    const done = isTerminal && status === 'completed';
                    const active = !isTerminal && i === 0;
                    return (
                        <li
                            key={stage}
                            className="flex items-center gap-2 text-sm"
                        >
                            <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs ${done
                                        ? 'bg-green-100 text-green-700'
                                        : active
                                            ? 'bg-indigo-100 text-indigo-700'
                                            : 'bg-slate-100 text-slate-400'
                                    }`}
                            >
                                {done ? '✓' : active ? '•' : i + 1}
                            </span>
                            <span
                                className={
                                    done
                                        ? 'text-slate-700'
                                        : active
                                            ? 'font-medium text-indigo-700'
                                            : 'text-slate-400'
                                }
                            >
                                {stage}
                            </span>
                        </li>
                    );
                })}
            </ol>

            {!isTerminal && (
                <p className="mt-6 flex items-center gap-2 text-sm text-slate-500">
                    <Spinner />
                    Analyzing changes. This usually takes a few minutes.
                </p>
            )}

            {status === 'failed' && (
                <div className="mt-6 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">
                    <p className="font-semibold">Review failed</p>
                    <p className="mt-1">
                        {session?.error_message ??
                            'The review could not be completed. Please try again.'}
                    </p>
                </div>
            )}

            {error && (
                <div className="mt-6 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">
                    {error}
                </div>
            )}
        </div>
    );
}

function StatusPill({ status }: { status: ReviewSession['status'] }) {
    const styles: Record<ReviewSession['status'], string> = {
        pending: 'bg-slate-100 text-slate-600',
        in_progress: 'bg-indigo-100 text-indigo-700',
        completed: 'bg-green-100 text-green-700',
        failed: 'bg-red-100 text-red-700',
    };
    const labels: Record<ReviewSession['status'], string> = {
        pending: 'Pending',
        in_progress: 'In Progress',
        completed: 'Completed',
        failed: 'Failed',
    };
    return (
        <span
            className={`rounded-full px-3 py-1 text-xs font-medium ${styles[status]}`}
        >
            {labels[status]}
        </span>
    );
}

function Spinner() {
    return (
        <svg
            className="h-4 w-4 animate-spin text-indigo-500"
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
