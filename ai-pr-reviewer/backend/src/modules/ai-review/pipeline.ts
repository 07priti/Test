import type { PrData } from '../github/types.js';
import { logger } from '../../config/logger.js';
import type { OpenAIClient } from './openai-client.js';
import { TokenTracker } from './token-tracker.js';
import {
    type Finding,
    type PipelineResult,
    type RequirementCheckResult,
    type StageName,
    type StageResult,
    type TestAssessmentResult,
} from './types.js';
import { analyzeRequirements } from './stages/requirement-analysis.js';
import { analyzeChangedFiles } from './stages/changed-file-analysis.js';
import { analyzeDependencies } from './stages/dependency-analysis.js';
import { analyzeBreakingChanges } from './stages/breaking-change-analysis.js';
import { detectBugs } from './stages/bug-detection.js';
import { analyzeSecurity } from './stages/security-analysis.js';
import { analyzeTestCoverage } from './stages/test-coverage-analysis.js';
import { deduplicateFindings } from './stages/final-deduplication.js';

/**
 * A stage in the review pipeline. Each stage is a pure function that takes the
 * shared inputs plus any accumulated context and returns a {@link StageResult}.
 */
type StageFn = (ctx: StageContext) => Promise<StageResult>;

interface StageContext {
    prData: PrData;
    fileContexts: Map<string, string>;
    callerMap: Map<string, string[]>;
    /** Results from previously completed stages, available for context. */
    previousResults: StageResult[];
}

const EMPTY_TEST_ASSESSMENT: TestAssessmentResult = {
    tests_reviewed: 0,
    tests_executed: 0,
    tests_passed: 0,
    tests_failed: 0,
    missing_scenarios: [],
    unexecuted_reasons: [],
};

/**
 * Orchestrates the multi-stage AI review pipeline.
 *
 * Stages run sequentially so that later stages can build on earlier results.
 * A stage that fails after its internal retries is recorded as incomplete and
 * the pipeline continues — a single bad stage must not crash the whole review.
 */
export class ReviewPipeline {
    private readonly openai: OpenAIClient;
    private readonly tokenTracker: TokenTracker;

    constructor(openai: OpenAIClient, tokenTracker?: TokenTracker) {
        this.openai = openai;
        this.tokenTracker = tokenTracker ?? openai.getTokenTracker();
    }

    /**
     * Runs the full pipeline against a PR and returns the aggregated result.
     */
    async run(
        prData: PrData,
        fileContexts: Map<string, string>,
        callerMap: Map<string, string[]>
    ): Promise<PipelineResult> {
        const startedAt = Date.now();
        const ctx: StageContext = {
            prData,
            fileContexts,
            callerMap,
            previousResults: [],
        };

        const stages: Array<{ name: StageName; fn: StageFn }> = [
            {
                name: 'requirement-analysis',
                fn: () => analyzeRequirements(this.openai, prData.description, prData.files),
            },
            {
                name: 'changed-file-analysis',
                fn: () => analyzeChangedFiles(this.openai, prData.files, fileContexts),
            },
            {
                name: 'dependency-analysis',
                fn: () => analyzeDependencies(this.openai, prData.files, callerMap),
            },
            {
                name: 'breaking-change-analysis',
                fn: () => analyzeBreakingChanges(this.openai, prData.files, callerMap),
            },
            {
                name: 'bug-detection',
                fn: () => detectBugs(this.openai, prData.files, fileContexts),
            },
            {
                name: 'security-analysis',
                fn: () => analyzeSecurity(this.openai, prData.files),
            },
            {
                name: 'test-coverage-analysis',
                fn: () => analyzeTestCoverage(this.openai, prData.files),
            },
        ];

        const allStageResults: StageResult[] = [];
        let incompleteStages: StageName[] = [];

        for (const stage of stages) {
            const stageStart = Date.now();
            try {
                const result = await stage.fn(ctx);
                allStageResults.push(result);
                ctx.previousResults.push(result);
                logger.info(
                    'pipeline stage completed',
                    {
                        stage: stage.name,
                        findings: result.findings.length,
                        durationMs: Date.now() - stageStart,
                    }
                );
            } catch (error) {
                // Record an empty/incomplete result and keep going.
                const incomplete: StageResult = {
                    stage: stage.name,
                    findings: [],
                    metadata: { error: String(error), incomplete: true },
                    tokenUsage: { input: 0, output: 0 },
                };
                allStageResults.push(incomplete);
                incompleteStages = [...incompleteStages, stage.name];
                logger.error(
                    'pipeline stage failed, continuing',
                    { stage: stage.name, error: String(error) }
                );
            }
        }

        // Final deduplication across all stages.
        const rawFindings: Finding[] = allStageResults.flatMap((r) => r.findings);
        const deduplicatedFindings = deduplicateFindings(rawFindings);

        const dedupResult: StageResult = {
            stage: 'final-deduplication',
            findings: deduplicatedFindings,
            metadata: {
                input_findings: rawFindings.length,
                output_findings: deduplicatedFindings.length,
                removed_duplicates: rawFindings.length - deduplicatedFindings.length,
            },
            tokenUsage: { input: 0, output: 0 },
        };
        allStageResults.push(dedupResult);

        const requirementChecks = extractRequirementChecks(allStageResults);
        const testAssessment = extractTestAssessment(allStageResults);

        if (incompleteStages.length > 0) {
            logger.warn('pipeline completed with incomplete stages', { incompleteStages });
        }

        logger.info(
            'pipeline complete',
            {
                totalFindings: deduplicatedFindings.length,
                incompleteStages,
                tokenUsage: this.tokenTracker.getTotal(),
                durationMs: Date.now() - startedAt,
            }
        );

        return {
            allStageResults,
            deduplicatedFindings,
            requirementChecks,
            testAssessment,
        };
    }
}

/**
 * Collects requirement checks from the requirement-analysis stage result.
 */
function extractRequirementChecks(results: StageResult[]): RequirementCheckResult[] {
    for (const result of results) {
        if (result.stage === 'requirement-analysis') {
            const checks = result.metadata.requirement_checks;
            if (Array.isArray(checks)) {
                return checks as RequirementCheckResult[];
            }
        }
    }
    return [];
}

/**
 * Collects the test assessment from the test-coverage-analysis stage result,
 * falling back to an empty assessment when unavailable.
 */
function extractTestAssessment(results: StageResult[]): TestAssessmentResult {
    for (const result of results) {
        if (result.stage === 'test-coverage-analysis') {
            const assessment = result.metadata.test_assessment;
            if (assessment && typeof assessment === 'object') {
                return assessment as TestAssessmentResult;
            }
        }
    }
    return EMPTY_TEST_ASSESSMENT;
}
