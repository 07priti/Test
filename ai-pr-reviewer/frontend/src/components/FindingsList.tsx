import { useMemo, useState } from 'react';
import FindingCard from './FindingCard';
import type { Finding, Severity } from '../services/types';

interface FindingsListProps {
    findings: Finding[];
    total: number;
    owner?: string;
    repo?: string;
    branch?: string;
}

const SEVERITY_ORDER: Severity[] = ['critical', 'high', 'medium', 'low'];

const SEVERITY_META: Record<Severity, { label: string; accent: string }> = {
    critical: { label: 'Critical', accent: 'text-red-600' },
    high: { label: 'High', accent: 'text-orange-600' },
    medium: { label: 'Medium', accent: 'text-yellow-700' },
    low: { label: 'Low', accent: 'text-blue-600' },
};

export default function FindingsList({
    findings,
    total,
    owner,
    repo,
    branch,
}: FindingsListProps) {
    const [filter, setFilter] = useState<Severity | 'all'>('all');

    const grouped = useMemo(() => {
        const map: Record<Severity, Finding[]> = {
            critical: [],
            high: [],
            medium: [],
            low: [],
        };
        for (const f of findings) {
            if (map[f.severity]) map[f.severity].push(f);
        }
        return map;
    }, [findings]);

    const visibleSeverities =
        filter === 'all' ? SEVERITY_ORDER : [filter];

    const hasVisible = visibleSeverities.some(
        (s) => grouped[s].length > 0
    );

    return (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-slate-800">
                    Findings{' '}
                    <span className="text-sm font-normal text-slate-500">
                        ({total} total)
                    </span>
                </h2>

                {/* Filter buttons */}
                <div className="flex flex-wrap gap-1.5">
                    <FilterButton
                        active={filter === 'all'}
                        onClick={() => setFilter('all')}
                        label={`All (${findings.length})`}
                    />
                    {SEVERITY_ORDER.map((sev) => (
                        <FilterButton
                            key={sev}
                            active={filter === sev}
                            onClick={() => setFilter(sev)}
                            label={`${SEVERITY_META[sev].label} (${grouped[sev].length})`}
                        />
                    ))}
                </div>
            </div>

            {findings.length === 0 ? (
                <EmptyState />
            ) : !hasVisible ? (
                <p className="py-8 text-center text-sm text-slate-500">
                    No {filter} findings.
                </p>
            ) : (
                <div className="space-y-6">
                    {visibleSeverities.map((sev) => {
                        const items = grouped[sev];
                        if (items.length === 0) return null;
                        return (
                            <div key={sev}>
                                <div className="mb-2 flex items-center gap-2">
                                    <h3
                                        className={`text-sm font-bold uppercase tracking-wide ${SEVERITY_META[sev].accent}`}
                                    >
                                        {SEVERITY_META[sev].label}
                                    </h3>
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                                        {items.length}
                                    </span>
                                </div>
                                <div className="space-y-2">
                                    {items.map((f, i) => (
                                        <FindingCard
                                            key={f.id ?? `${f.file_path}-${f.line_start ?? i}`}
                                            finding={f}
                                            owner={owner}
                                            repo={repo}
                                            branch={branch}
                                        />
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}

function FilterButton({
    active,
    onClick,
    label,
}: {
    active: boolean;
    onClick: () => void;
    label: string;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
        >
            {label}
        </button>
    );
}

function EmptyState() {
    return (
        <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-2xl">
                ✓
            </div>
            <p className="text-sm font-medium text-slate-700">
                No findings detected
            </p>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
                The reviewer did not identify any issues in this pull request.
            </p>
        </div>
    );
}
