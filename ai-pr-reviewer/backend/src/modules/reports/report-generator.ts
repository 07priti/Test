import type { PrData } from '../github/types.js';
import type { PipelineResult } from '../ai-review/types.js';
import { determineVerdict } from './verdict.js';
import type { PrInfo, ReviewReport, ReviewSummary } from './types.js';

/**
 * Extra context about the reviewed PR that is not always derivable from the
 * PR payload alone (e.g. the canonical owner/repo used to fetch it).
 */
export interface ReportContext {
    owner: string;
    repo: string;
}

/**
 * Assembles the final {@link ReviewReport} from the raw PR data and the
 * pipeline result. This is a pure function: it performs no I/O and simply
 * shapes the data into the report structure consumed by the API layer.
 */
export async function generateReport(
    sessionId: string,
    prData: PrData,
    pipelineResult: PipelineResult,
    context?: ReportContext
): Promise<ReviewReport> {
    const findings = pipelineResult.deduplicatedFindings;

    const summary: ReviewSummary = {
        totalFindings: findings.length,
        critical: findings.filter((f) => f.severity === 'critical').length,
        high: findings.filter((f) => f.severity === 'high').length,
        medium: findings.filter((f) => f.severity === 'medium').length,
        low: findings.filter((f) => f.severity === 'low').length,
        missingRequirements: pipelineResult.requirementChecks.filter(
            (c) => c.status === 'missing'
        ).length,
        potentialBreakingChanges: findings.filter(
            (f) => f.category === 'breaking_change'
        ).length,
    };

    const prInfo: PrInfo = {
        url: prData.metadata.html_url,
        title: prData.metadata.title,
        owner: context?.owner ?? '',
        repo: context?.repo ?? '',
        prNumber: prData.metadata.number,
        baseBranch: prData.metadata.base_ref,
        headBranch: prData.metadata.head_ref,
        totalFilesChanged: prData.files.length,
    };

    return {
        sessionId,
        prInfo,
        summary,
        findings,
        requirementChecks: pipelineResult.requirementChecks,
        testAssessment: pipelineResult.testAssessment,
        verdict: determineVerdict(pipelineResult),
    };
}
