import { useState } from 'react';
import type { Finding, Severity } from '../services/types';

interface FindingCardProps {
    finding: Finding;
    /** Repository owner, used to build the GitHub permalink. */
    owner?: string;
    /** Repository name, used to build the GitHub permalink. */
    repo?: string;
    /** Branch to link against (defaults to the head branch). */
    branch?: string;
}

const SEVERITY_STYLES: Record<Severity, string> = {
    critical: 'bg-red-100 text-red-700 ring-red-200',
    high: 'bg-orange-100 text-orange-700 ring-orange-200',
    medium: 'bg-yellow-100 text-yellow-800 ring-yellow-200',
    low: 'bg-blue-100 text-blue-700 ring-blue-200',
};

const CATEGORY_LABELS: Record<string, string> = {
    breaking_change: 'Breaking Change',
    bug: 'Bug',
    security: 'Security',
    performance: 'Performance',
    missing_requirement: 'Missing Requirement',
    edge_case: 'Edge Case',
    code_quality: 'Code Quality',
    test_coverage: 'Test Coverage',
};

export default function FindingCard({
    finding,
    owner,
    repo,
    branch,
}: FindingCardProps) {
    const [expanded, setExpanded] = useState(false);

    const line = finding.line_start ?? null;
    const githubUrl =
        owner && repo
            ? `https://github.com/${owner}/${repo}/blob/${branch ?? 'HEAD'}/${finding.file_path}${line ? `#L${line}` : ''
            }`
            : null;

    return (
        <div className="rounded-lg border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
            <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="flex w-full items-start gap-3 p-4 text-left"
                aria-expanded={expanded}
            >
                <span
                    className={`mt-0.5 shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ring-1 ${SEVERITY_STYLES[finding.severity]}`}
                >
                    {finding.severity}
                </span>

                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-800">
                            {finding.title}
                        </h3>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                            {CATEGORY_LABELS[finding.category] ?? finding.category}
                        </span>
                        {finding.verification_status === 'unverified' && (
                            <span className="rounded bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">
                                Unverified
                            </span>
                        )}
                    </div>

                    <div className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                        {githubUrl ? (
                            <a
                                href={githubUrl}
                                target="_blank"
                                rel="noreferrer noopener"
                                onClick={(e) => e.stopPropagation()}
                                className="font-mono text-indigo-600 hover:underline"
                            >
                                {finding.file_path}
                                {line ? `:${line}` : ''}
                            </a>
                        ) : (
                            <span className="font-mono">{finding.file_path}</span>
                        )}
                    </div>
                </div>

                <svg
                    className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''
                        }`}
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                >
                    <path
                        fillRule="evenodd"
                        d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                        clipRule="evenodd"
                    />
                </svg>
            </button>

            {expanded && (
                <div className="space-y-4 border-t border-slate-100 px-4 pb-4 pt-3 text-sm">
                    <Section label="Description">{finding.description}</Section>
                    <Section label="Why it matters">{finding.why_it_matters}</Section>
                    {finding.trigger_scenario && (
                        <Section label="Trigger scenario">{finding.trigger_scenario}</Section>
                    )}
                    {finding.suggested_fix && (
                        <Section label="Suggested fix">{finding.suggested_fix}</Section>
                    )}
                    {finding.code_evidence && (
                        <div>
                            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                Code Evidence
                            </p>
                            <pre className="overflow-x-auto rounded-md bg-slate-900 p-3 text-xs leading-relaxed text-slate-100">
                                <code>{finding.code_evidence}</code>
                            </pre>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function Section({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {label}
            </p>
            <p className="whitespace-pre-wrap text-slate-700">{children}</p>
        </div>
    );
}
