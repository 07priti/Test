import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getHistory, ApiError } from '../services/api';
import type { HistoryFilters, HistoryItem, Verdict } from '../services/types';

interface ReviewHistoryProps {
    /** Optional initial filters (owner / repo / status). */
    initialFilters?: Omit<HistoryFilters, 'page' | 'limit'>;
    /** Page size. Defaults to 10. */
    pageSize?: number;
}

const VERDICT_BADGE: Record<Verdict, string> = {
    ready_to_merge: 'bg-green-100 text-green-700',
    needs_changes: 'bg-orange-100 text-orange-700',
    review_incomplete: 'bg-slate-200 text-slate-600',
};

const VERDICT_LABEL: Record<Verdict, string> = {
    ready_to_merge: 'Ready to Merge',
    needs_changes: 'Needs Changes',
    review_incomplete: 'Incomplete',
};

export default function ReviewHistory({
    initialFilters,
    pageSize = 10,
}: ReviewHistoryProps) {
    const navigate = useNavigate();
    const [items, setItems] = useState<HistoryItem[]>([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await getHistory({
                ...initialFilters,
                page,
                limit: pageSize,
            });
            setItems(data.sessions);
            setTotal(data.total);
        } catch (err) {
            setError(
                err instanceof ApiError ? err.message : 'Failed to load history.'
            );
        } finally {
            setLoading(false);
        }
    }, [initialFilters, page, pageSize]);

    useEffect(() => {
        load();
    }, [load]);

    return (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <h2 className="text-lg font-semibold text-slate-800">Review History</h2>
                {!loading && total > 0 && (
                    <span className="text-sm text-slate-500">{total} reviews</span>
                )}
            </div>

            {loading ? (
                <LoadingRows />
            ) : error ? (
                <p className="px-5 py-8 text-center text-sm text-red-600">{error}</p>
            ) : items.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-slate-500">
                    No reviews yet. Start one above to see it here.
                </p>
            ) : (
                <>
                    <ul className="divide-y divide-slate-100">
                        {items.map((item) => (
                            <li key={item.id}>
                                <button
                                    type="button"
                                    onClick={() => navigate(`/review/${item.id}`)}
                                    className="flex w-full items-center gap-4 px-5 py-3 text-left transition hover:bg-slate-50"
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium text-slate-800">
                                            {item.pr_title ?? `PR #${item.pr_number}`}
                                        </p>
                                        <p className="mt-0.5 truncate text-xs text-slate-500">
                                            {item.owner}/{item.repo} · PR #{item.pr_number} ·{' '}
                                            {formatDate(item.created_at)}
                                        </p>
                                    </div>

                                    <FindingCount item={item} />

                                    {item.verdict ? (
                                        <span
                                            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${VERDICT_BADGE[item.verdict]}`}
                                        >
                                            {VERDICT_LABEL[item.verdict]}
                                        </span>
                                    ) : (
                                        <StatusBadge status={item.status} />
                                    )}
                                </button>
                            </li>
                        ))}
                    </ul>

                    {/* Pagination */}
                    {totalPages > 1 && (
                        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
                            <button
                                type="button"
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                disabled={page <= 1}
                                className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                ← Previous
                            </button>
                            <span className="text-sm text-slate-500">
                                Page {page} of {totalPages}
                            </span>
                            <button
                                type="button"
                                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                disabled={page >= totalPages}
                                className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Next →
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

function FindingCount({ item }: { item: HistoryItem }) {
    if (item.critical_count > 0) {
        return (
            <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">
                {item.critical_count} critical
            </span>
        );
    }
    return (
        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            {item.total_findings} finding{item.total_findings === 1 ? '' : 's'}
        </span>
    );
}

function StatusBadge({ status }: { status: HistoryItem['status'] }) {
    const styles: Record<HistoryItem['status'], string> = {
        pending: 'bg-slate-100 text-slate-600',
        in_progress: 'bg-indigo-100 text-indigo-700',
        completed: 'bg-green-100 text-green-700',
        failed: 'bg-red-100 text-red-700',
    };
    return (
        <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium capitalize ${styles[status]}`}
        >
            {status.replace('_', ' ')}
        </span>
    );
}

function LoadingRows() {
    return (
        <ul className="divide-y divide-slate-100">
            {Array.from({ length: 4 }).map((_, i) => (
                <li key={i} className="animate-pulse px-5 py-4">
                    <div className="h-4 w-2/3 rounded bg-slate-200" />
                    <div className="mt-2 h-3 w-1/3 rounded bg-slate-100" />
                </li>
            ))}
        </ul>
    );
}

function formatDate(iso: string): string {
    try {
        return new Date(iso).toLocaleString(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short',
        });
    } catch {
        return iso;
    }
}
