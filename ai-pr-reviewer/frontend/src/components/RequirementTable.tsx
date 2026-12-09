import type { RequirementCheck, RequirementStatus } from '../services/types';

interface RequirementTableProps {
    requirements: RequirementCheck[];
}

const STATUS_META: Record<
    RequirementStatus,
    { label: string; badge: string }
> = {
    implemented: {
        label: 'Implemented',
        badge: 'bg-green-100 text-green-700 ring-green-200',
    },
    partial: {
        label: 'Partial',
        badge: 'bg-yellow-100 text-yellow-800 ring-yellow-200',
    },
    missing: {
        label: 'Missing',
        badge: 'bg-red-100 text-red-700 ring-red-200',
    },
};

export default function RequirementTable({
    requirements,
}: RequirementTableProps) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold text-slate-800">
                Requirements
            </h2>

            {requirements.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                    No requirements were extracted from this pull request.
                </p>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                                <th className="px-3 py-2 font-semibold">Requirement</th>
                                <th className="px-3 py-2 font-semibold">Status</th>
                                <th className="px-3 py-2 font-semibold">Evidence</th>
                                <th className="px-3 py-2 font-semibold">File</th>
                            </tr>
                        </thead>
                        <tbody>
                            {requirements.map((req, i) => {
                                const meta = STATUS_META[req.status];
                                return (
                                    <tr
                                        key={req.id ?? i}
                                        className="border-b border-slate-100 align-top last:border-0"
                                    >
                                        <td className="px-3 py-3 font-medium text-slate-800">
                                            {req.requirement_text}
                                        </td>
                                        <td className="px-3 py-3">
                                            <span
                                                className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${meta.badge}`}
                                            >
                                                {meta.label}
                                            </span>
                                        </td>
                                        <td className="px-3 py-3 text-slate-600">
                                            {req.evidence ?? (
                                                <span className="text-slate-400">—</span>
                                            )}
                                        </td>
                                        <td className="px-3 py-3">
                                            {req.file_path ? (
                                                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
                                                    {req.file_path}
                                                </code>
                                            ) : (
                                                <span className="text-slate-400">—</span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}
