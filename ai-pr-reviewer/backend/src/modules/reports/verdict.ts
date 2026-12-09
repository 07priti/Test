import type { PipelineResult, Verdict } from '../ai-review/types.js';

/**
 * Determines the overall verdict for a review based on the pipeline result.
 *
 * Decision rules (evaluated in order):
 *  1. If any stage failed (recorded as incomplete) → `review_incomplete`.
 *  2. If any critical or high finding exists        → `needs_changes`.
 *  3. If there are no findings at all               → `ready_to_merge`.
 *  4. Otherwise (only medium/low findings)          → `needs_changes`
 *     (a deliberately conservative default).
 */
export function determineVerdict(pipelineResult: PipelineResult): Verdict {
    const hasFailedStage = pipelineResult.allStageResults.some(
        (stage) => stage.metadata.incomplete === true
    );
    if (hasFailedStage) {
        return 'review_incomplete';
    }

    const findings = pipelineResult.deduplicatedFindings;

    const hasBlockingFinding = findings.some(
        (f) => f.severity === 'critical' || f.severity === 'high'
    );
    if (hasBlockingFinding) {
        return 'needs_changes';
    }

    if (findings.length === 0) {
        return 'ready_to_merge';
    }

    // Only medium/low findings remain — be conservative and request changes.
    return 'needs_changes';
}
