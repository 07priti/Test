import type { TestAssessment } from '../services/types';

interface TestResultsProps {
    assessment: TestAssessment;
}

export default function TestResults({ assessment }: TestResultsProps) {
    const stats = [
        { label: 'Reviewed', value: assessment.tests_reviewed, color: 'text-slate-800' },
        { label: 'Executed', value: assessment.tests_executed, color: 'text-indigo-600' },
        { label: 'Passed', value: assessment.tests_passed, color: 'text-green-600' },
        { label: 'Failed', value: assessment.tests_failed, color: 'text-red-600' },
    ];

    return (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold text-slate-800">
                Test Assessment
            </h2>

            {/* Summary stats */}
            <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {stats.map((s) => (
                    <div
                        key={s.label}
                        className="rounded-lg border border-slate-100 bg-slate-50 p-4 text-center"
                    >
                        <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                        <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-500">
                            {s.label}
                        </p>
                    </div>
                ))}
            </div>

            {assessment.summary && (
                <p className="mb-5 rounded-md bg-slate-50 px-4 py-3 text-sm text-slate-600">
                    {assessment.summary}
                </p>
            )}

            {/* Missing scenarios */}
            <div className="mb-5">
                <h3 className="mb-2 text-sm font-semibold text-slate-700">
                    Missing Test Scenarios{' '}
                    <span className="font-normal text-slate-400">
                        ({assessment.missing_scenarios.length})
                    </span>
                </h3>
                {assessment.missing_scenarios.length === 0 ? (
                    <p className="text-sm text-slate-500">
                        No missing scenarios identified.
                    </p>
                ) : (
                    <ul className="space-y-2">
                        {assessment.missing_scenarios.map((sc, i) => (
                            <li
                                key={i}
                                className="flex items-start gap-2 rounded-md border border-yellow-100 bg-yellow-50 px-3 py-2 text-sm text-slate-700"
                            >
                                <span className="mt-0.5 text-yellow-600">⚠</span>
                                <div>
                                    <p>{sc.description}</p>
                                    {sc.file_path && (
                                        <code className="mt-0.5 block text-xs text-slate-500">
                                            {sc.file_path}
                                        </code>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* Unexecuted reasons */}
            <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">
                    Unexecuted Tests{' '}
                    <span className="font-normal text-slate-400">
                        ({assessment.unexecuted_reasons.length})
                    </span>
                </h3>
                {assessment.unexecuted_reasons.length === 0 ? (
                    <p className="text-sm text-slate-500">
                        All reviewed tests were executed.
                    </p>
                ) : (
                    <ul className="space-y-2">
                        {assessment.unexecuted_reasons.map((r, i) => (
                            <li
                                key={i}
                                className="rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-sm"
                            >
                                <p className="font-mono text-xs font-medium text-slate-700">
                                    {r.test_name}
                                </p>
                                <p className="mt-0.5 text-slate-600">{r.reason}</p>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </section>
    );
}
