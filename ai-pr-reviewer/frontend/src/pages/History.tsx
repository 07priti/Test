import { useMemo, useState } from 'react';
import ReviewHistory from '../components/ReviewHistory';
import type { SessionStatus } from '../services/types';

const STATUS_OPTIONS: Array<{ value: SessionStatus | ''; label: string }> = [
    { value: '', label: 'All statuses' },
    { value: 'pending', label: 'Pending' },
    { value: 'in_progress', label: 'In Progress' },
    { value: 'completed', label: 'Completed' },
    { value: 'failed', label: 'Failed' },
];

export default function History() {
    const [owner, setOwner] = useState('');
    const [repo, setRepo] = useState('');
    const [status, setStatus] = useState<SessionStatus | ''>('');

    // Memoise the filters object so ReviewHistory only refetches when a
    // filter actually changes (not on every keystroke of an empty field).
    const filters = useMemo(
        () => ({
            owner: owner.trim() || undefined,
            repo: repo.trim() || undefined,
            status: status || undefined,
        }),
        [owner, repo, status]
    );

    return (
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
            <h1 className="mb-6 text-2xl font-bold tracking-tight text-slate-900">
                Review History
            </h1>

            {/* Filters */}
            <div className="mb-6 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3">
                <FilterField label="Owner">
                    <input
                        type="text"
                        value={owner}
                        onChange={(e) => setOwner(e.target.value)}
                        placeholder="e.g. acme"
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    />
                </FilterField>
                <FilterField label="Repository">
                    <input
                        type="text"
                        value={repo}
                        onChange={(e) => setRepo(e.target.value)}
                        placeholder="e.g. webapp"
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    />
                </FilterField>
                <FilterField label="Status">
                    <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as SessionStatus | '')}
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    >
                        {STATUS_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                </FilterField>
            </div>

            <ReviewHistory initialFilters={filters} pageSize={15} />
        </div>
    );
}

function FilterField({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <label className="block">
            <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">
                {label}
            </span>
            {children}
        </label>
    );
}
