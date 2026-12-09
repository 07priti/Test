import { query } from '../config/database.js';
import { parsePrUrl } from '../modules/pull-requests/url-parser.js';
import { PrAnalyzer } from '../modules/pull-requests/pr-analyzer.js';
import { ReviewPipeline } from '../modules/ai-review/pipeline.js';
import type { OpenAIClient } from '../modules/ai-review/openai-client.js';
import type { GithubClient } from '../modules/github/github-client.js';
import { RateLimitError } from '../modules/github/github-client.js';
import { PrAccessError, OpenAiError } from '../modules/errors.js';
import { generateReport } from '../modules/reports/report-generator.js';
import { logger } from '../config/logger.js';
import {
    completeSession,
    createSession,
    updateSessionStatus,
} from './session-service.js';
import { saveFindings } from './finding-service.js';

/**
 * Orchestrates the end-to-end review workflow: session creation, PR fetching,
 * pipeline execution, report generation, and persistence.
 */
export class ReviewService {
    private readonly github: GithubClient;
    private readonly openai: OpenAIClient;

    constructor(github: GithubClient, openai: OpenAIClient) {
        this.github = github;
        this.openai = openai;
    }

    /**
     * Starts a review for the given PR URL. Creates a `pending` session and
     * kicks off the (long-running) review in the background, returning the
     * session id immediately so the caller can poll for progress.
     */
    async startReview(prUrl: string): Promise<{ sessionId: string }> {
        const { owner, repo, prNumber } = parsePrUrl(prUrl);

        const sessionId = await createSession({ prUrl, owner, repo, prNumber });

        // Fire-and-forget: the review runs asynchronously and must not block
        // the HTTP response. Errors are handled inside executeReview.
        void this.executeReview(sessionId, owner, repo, prNumber).catch((error) => {
            logger.error(
                'unhandled error in review execution',
                { sessionId, error: String(error) }
            );
        });

        return { sessionId };
    }

    /**
     * Runs the full review for an existing session and persists all results.
     * Any failure marks the session as `failed` with an error message.
     */
    private async executeReview(
        sessionId: string,
        owner: string,
        repo: string,
        prNumber: number
    ): Promise<void> {
        try {
            await updateSessionStatus(sessionId, 'in_progress');

            const analyzer = new PrAnalyzer(this.github);
            let analysis;
            try {
                analysis = await analyzer.analyze(owner, repo, prNumber);
            } catch (error) {
                throw this.toPrAccessError(error, owner, repo, prNumber);
            }
            const { prData, fileContexts, callerMap } = analysis;

            const pipeline = new ReviewPipeline(this.openai);
            let pipelineResult;
            try {
                pipelineResult = await pipeline.run(prData, fileContexts, callerMap);
            } catch (error) {
                throw this.toOpenAiError(error);
            }

            const report = await generateReport(sessionId, prData, pipelineResult, {
                owner,
                repo,
            });

            // Persist findings, requirement checks, and test assessment.
            await saveFindings(sessionId, report.findings);
            await this.saveRequirementChecks(sessionId, report.requirementChecks);
            await this.saveTestAssessment(sessionId, report.testAssessment);

            const tokenUsage = this.openai.getTokenTracker().getTotal();

            await completeSession(sessionId, {
                verdict: report.verdict,
                totalFilesChanged: report.prInfo.totalFilesChanged,
                totalFindings: report.summary.totalFindings,
                criticalCount: report.summary.critical,
                highCount: report.summary.high,
                mediumCount: report.summary.medium,
                lowCount: report.summary.low,
                tokenUsageInput: tokenUsage.input,
                tokenUsageOutput: tokenUsage.output,
                prTitle: report.prInfo.title,
                baseBranch: report.prInfo.baseBranch,
                headBranch: report.prInfo.headBranch,
            });

            logger.info(
                'review completed',
                { sessionId, verdict: report.verdict, findings: report.summary.totalFindings }
            );
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            logger.error('review failed', { sessionId, error: message });
            await updateSessionStatus(sessionId, 'failed', { error_message: message }).catch(
                (dbError) => {
                    logger.error(
                        'failed to persist error status',
                        { sessionId, error: String(dbError) }
                    );
                }
            );
        }
    }

    /**
     * Converts a raw GitHub failure into a {@link PrAccessError} carrying the
     * actual reason. Rate-limit exhaustion is reported distinctly; other
     * failures (404 not found, 403 no access, etc.) are surfaced with the
     * upstream message so callers see why the PR could not be read.
     */
    private toPrAccessError(error: unknown, owner: string, repo: string, prNumber: number): PrAccessError {
        if (error instanceof RateLimitError) {
            return new PrAccessError(
                `GitHub API rate limit exceeded while fetching ${owner}/${repo}#${prNumber}. ${error.message}`
            );
        }
        const status = (error as { status?: number })?.status;
        const upstream = error instanceof Error ? error.message : String(error);
        const hint =
            status === 404
                ? `Pull request ${owner}/${repo}#${prNumber} was not found (it may not exist or you lack access).`
                : status === 403
                    ? `Access to ${owner}/${repo}#${prNumber} was denied (the repository may be private or the token lacks permission).`
                    : `Unable to access pull request ${owner}/${repo}#${prNumber}.`;
        return new PrAccessError(`${hint} Details: ${upstream}`);
    }

    /**
     * Converts a raw OpenAI failure into an {@link OpenAiError} carrying the
     * actual reason and, when available, the upstream HTTP status so the HTTP
     * layer can map it to a precise 4xx response.
     */
    private toOpenAiError(error: unknown): OpenAiError {
        const status = (error as { status?: number })?.status;
        const upstream = error instanceof Error ? error.message : String(error);
        const hint =
            status === 401
                ? 'OpenAI rejected the API key (it may be invalid or a placeholder).'
                : status === 402 || status === 429
                    ? 'OpenAI request failed due to quota, billing, or rate limiting.'
                    : 'The AI review model request failed.';
        return new OpenAiError(`${hint} Details: ${upstream}`, status);
    }

    /**
     * Persists requirement check results, replacing any previous rows.
     */
    private async saveRequirementChecks(
        sessionId: string,
        checks: import('../modules/ai-review/types.js').RequirementCheckResult[]
    ): Promise<void> {
        await query('DELETE FROM requirement_checks WHERE session_id = $1', [sessionId]);
        for (const check of checks) {
            await query(
                `INSERT INTO requirement_checks
                    (session_id, requirement_text, status, evidence, file_path, notes)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [
                    sessionId,
                    check.requirement_text,
                    check.status,
                    check.evidence ?? null,
                    check.file_path ?? null,
                    check.notes ?? null,
                ]
            );
        }
    }

    /**
     * Persists the test assessment, upserting on the unique session_id.
     */
    private async saveTestAssessment(
        sessionId: string,
        assessment: import('../modules/ai-review/types.js').TestAssessmentResult
    ): Promise<void> {
        await query(
            `INSERT INTO test_assessments
                (session_id, tests_reviewed, tests_executed, tests_passed, tests_failed,
                 missing_scenarios, unexecuted_reasons, summary)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             ON CONFLICT (session_id) DO UPDATE SET
                tests_reviewed = EXCLUDED.tests_reviewed,
                tests_executed = EXCLUDED.tests_executed,
                tests_passed = EXCLUDED.tests_passed,
                tests_failed = EXCLUDED.tests_failed,
                missing_scenarios = EXCLUDED.missing_scenarios,
                unexecuted_reasons = EXCLUDED.unexecuted_reasons,
                summary = EXCLUDED.summary`,
            [
                sessionId,
                assessment.tests_reviewed,
                assessment.tests_executed,
                assessment.tests_passed,
                assessment.tests_failed,
                JSON.stringify(assessment.missing_scenarios),
                JSON.stringify(assessment.unexecuted_reasons),
                assessment.summary ?? null,
            ]
        );
    }
}
