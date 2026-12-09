import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
    getFindings,
    getRequirements,
    getReview,
    getTestAssessment,
    ApiError,
} from '../services/api';
import type {
    Finding,
    RequirementCheck,
    ReviewDetails,
    TestAssessment,
} from '../services/types';
import VerdictBanner from '../components/VerdictBanner';
import ReviewProgress from '../components/ReviewProgress';
import FindingsList from '../components/FindingsList';
import RequirementTable from '../components/RequirementTable';
import TestResults from '../components/TestResults';

export default function ReviewDetail() {
    const { sessionId = '' } = useParams<{ sessionId: string }>();

    const [details, setDetails] = useState<ReviewDetails | null>(null);
    const [findings, setFindings] = useState<Finding[]>([]);
    const [findingsTotal, setFindingsTotal] = useState(0);
    const [requirements, setRequirements] = useState<RequirementCheck[]>([]);
    const [testAssessment, setTestAssessment] = useState<TestAssessment | null>(
        null
    );
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Load the session (and re-load when it transitions to completed).
    useEffect(() => {
        let cancelled = false;
        let timer: number | undefined;

        async function loadSession() {
            try {
                const d = await getReview(sessionId);
                if (cancelled) return;
                setDetails(d);
                setError(null);

                const status = d.session.status;
                if (status === 'completed') {
                    setLoading(false);
                    await Promise.allSettled([loadFindings(), loadExtras()]);
                } else if (status !== 'failed') {
                    // Still running — keep polling the session.
                    timer = window.setTimeout(loadSession, 3000);
                } else {
                    setLoading(false);
                }
            } catch (err) {
                if (cancelled) return;
                setError(
                    err instanceof ApiError ? err.message : 'Failed to load review.'
                );
                setLoading(false);
            }
        }

        async function loadFindings() {
            const data = await getFindings(sessionId, { limit: 200 });
            if (!cancelled) {
                setFindings(data.findings);
                setFindingsTotal(data.total);
            }
        }

        async function loadExtras() {
            const [reqs, tests] = await Promise.all([
                getRequirements(sessionId),
                getTestAssessment(sessionId),
            ]);
            if (!cancelled) {
                setRequirements(reqs);
                setTestAssessment(tests);
            }
        }

        loadSession();

        return () => {
            cancelled = true;
            if (timer !== undefined) window.clearTimeout(timer);
        };
    }, [sessionId]);

    if (error) {
        return (
            <div className="mx-auto max-w-4xl px-4 py-16 text-center">
                <p className="text-sm font-medium text-red-600">{error}</p>
                <Link
                    to="/"
                    className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:underline"
                >
                    ← Back to dashboard
                </Link>
            </div>
        );
    }

    const session = details?.session ?? null;
    const isCompleted = session?.status === 'completed';

    return (
        <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <Link
                    to="/"
                    className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-700"
                >
                    ← Dashboard
                </Link>
                {session && (
                    <span className="font-mono text-xs text-slate-400">
                        {session.id.slice(0, 8)}
                    </span>
                )}
            </div>

            {!details || !session || loading ? (
                <ReviewProgress sessionId={sessionId} />
            ) : session.status === 'failed' ? (
                <ReviewProgress sessionId={sessionId} />
            ) : isCompleted ? (
                <>
                    <VerdictBanner verdict={session.verdict} />
                    <PrInfoCard session={session} />
                    <FindingsList
                        findings={findings}
                        total={findingsTotal}
                        owner={session.owner}
                        repo={session.repo}
                        branch={session.head_branch ?? undefined}
                    />
                    <RequirementTable requirements={requirements} />
                    {testAssessment && <TestResults assessment={testAssessment} />}
                </>
            ) : (
                <ReviewProgress sessionId={sessionId} />
            )}
        </div>
    );
}

function PrInfoCard({ session }: { session: NonNullable<ReviewDetails['session']> }) {
    const prUrl = `https://github.com/${session.owner}/${session.repo}/pull/${session.pr_number}`;
    const rows: Array<[string, React.ReactNode]> = [
        ['Repository', `${session.owner}/${session.repo}`],
        ['PR', `#${session.pr_number}`],
        [
            'Branches',
            session.base_branch && session.head_branch ? (
                <span className="font-mono text-xs">
                    {session.base_branch} ← {session.head_branch}
                </span>
            ) : (
                '—'
            ),
        ],
        ['Files changed', session.total_files_changed ?? '—'],
        [
            'Tokens used',
            `${session.token_usage_input.toLocaleString()} in / ${session.token_usage_output.toLocaleString()} out`,
        ],
    ];

    return (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-lg font-semibold text-slate-800">
                    {session.pr_title ?? `Pull Request #${session.pr_number}`}
                </h2>
                <a
                    href={prUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-sm font-medium text-indigo-600 hover:underline"
                >
                    View on GitHub →
                </a>
            </div>
            <dl className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                {rows.map(([label, value]) => (
                    <div key={label} className="flex items-baseline justify-between gap-4 border-b border-slate-100 pb-2">
                        <dt className="text-sm text-slate-500">{label}</dt>
                        <dd className="text-right text-sm font-medium text-slate-800">
                            {value}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
