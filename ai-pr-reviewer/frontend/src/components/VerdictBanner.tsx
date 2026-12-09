import type { Verdict } from '../services/types';

interface VerdictBannerProps {
    verdict: Verdict | null;
}

const VERDICT_META: Record<
    Verdict,
    { label: string; container: string; icon: string; explanation: string }
> = {
    ready_to_merge: {
        label: '✓ READY TO MERGE',
        container: 'border-green-300 bg-green-50',
        icon: 'text-green-600',
        explanation:
            'No blocking issues were found. The changes are safe to merge.',
    },
    needs_changes: {
        label: '⚠ NEEDS CHANGES',
        container: 'border-orange-300 bg-orange-50',
        icon: 'text-orange-600',
        explanation:
            'Blocking issues (critical or high severity) were detected. Address the findings below before merging.',
    },
    review_incomplete: {
        label: '◻ REVIEW INCOMPLETE',
        container: 'border-slate-300 bg-slate-100',
        icon: 'text-slate-500',
        explanation:
            'The review could not be fully completed. Results may be partial — re-run the review for a complete assessment.',
    },
};

export default function VerdictBanner({ verdict }: VerdictBannerProps) {
    if (!verdict) {
        return (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
                No verdict available yet.
            </div>
        );
    }

    const meta = VERDICT_META[verdict];

    return (
        <div
            className={`rounded-xl border-2 p-6 shadow-sm ${meta.container}`}
            role="status"
        >
            <p
                className={`text-2xl font-extrabold tracking-tight sm:text-3xl ${meta.icon}`}
            >
                {meta.label}
            </p>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
                {meta.explanation}
            </p>
        </div>
    );
}
