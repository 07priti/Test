import { z } from 'zod';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import type { FileChange } from '../../github/types.js';
import { logger } from '../../../config/logger.js';
import { processInBatches } from '../../../utils/batch.js';
import type { OpenAIClient } from '../openai-client.js';
import { FindingSchema, type Finding, type StageName, type StageResult } from '../types.js';

const STAGE: StageName = 'changed-file-analysis';

/** Number of files analysed per AI call. */
const BATCH_SIZE = 10;

/** Maximum characters of surrounding context included per file. */
const MAX_CONTEXT_CHARS = 8_000;

/** Maximum characters of a single diff patch included in the prompt. */
const MAX_PATCH_CHARS = 12_000;

const RESPONSE_SCHEMA = {
    type: 'object',
    properties: {
        findings: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
                    category: {
                        type: 'string',
                        enum: [
                            'breaking_change',
                            'bug',
                            'security',
                            'performance',
                            'missing_requirement',
                            'edge_case',
                            'code_quality',
                            'test_coverage',
                        ],
                    },
                    title: { type: 'string' },
                    file_path: { type: 'string' },
                    line_start: { type: 'number' },
                    line_end: { type: 'number' },
                    description: { type: 'string' },
                    why_it_matters: { type: 'string' },
                    trigger_scenario: { type: 'string' },
                    suggested_fix: { type: 'string' },
                    code_evidence: { type: 'string' },
                    verification_status: { type: 'string', enum: ['confirmed', 'unverified'] },
                },
                required: [
                    'severity',
                    'category',
                    'title',
                    'file_path',
                    'description',
                    'why_it_matters',
                ],
                additionalProperties: false,
            },
        },
    },
    required: ['findings'],
    additionalProperties: false,
} as const;

const ParsedResponseSchema = z.object({
    findings: z.array(FindingSchema.omit({ id: true, stage: true })),
});

function truncate(value: string | undefined, max: number): string {
    if (!value) return '';
    return value.length > max ? `${value.slice(0, max)}\n... (truncated)` : value;
}

/**
 * Renders a batch of file changes into a prompt section, including each file's
 * diff and (when available) surrounding source context.
 */
function renderBatch(batch: FileChange[], fileContexts: Map<string, string>): string {
    const sections = batch.map((file) => {
        const context = truncate(fileContexts.get(file.path), MAX_CONTEXT_CHARS);
        const patch = truncate(file.patch, MAX_PATCH_CHARS);
        return [
            `### File: ${file.path}`,
            `Change type: ${file.change_type} (+${file.additions}/-${file.deletions})`,
            '',
            '#### Diff',
            patch || '(no diff available)',
            '',
            '#### Surrounding Context',
            context || '(no context available)',
        ].join('\n');
    });

    return sections.join('\n\n---\n\n');
}

function buildPrompt(batch: FileChange[], fileContexts: Map<string, string>): string {
    return [
        'You are an expert code reviewer. Review the following changed files and report concrete',
        'issues: bugs, edge cases, and code quality problems.',
        '',
        'Rules:',
        '- Only report issues you can justify from the provided code. Do not speculate.',
        '- For each finding, cite the exact file path and, when possible, line numbers.',
        '- Use category "bug" for correctness defects, "edge_case" for unhandled boundary',
        '  conditions, and "code_quality" for maintainability concerns.',
        '- Set verification_status to "confirmed" only when the issue is clearly present in the',
        '  shown code; otherwise use "unverified".',
        '',
        '## Changed Files',
        renderBatch(batch, fileContexts),
    ].join('\n');
}

/**
 * Analyses changed files in batches of {@link BATCH_SIZE}, asking the AI for
 * bugs, edge cases, and code-quality issues in each batch. Findings from all
 * batches are aggregated into a single {@link StageResult}.
 */
export async function analyzeChangedFiles(
    openai: OpenAIClient,
    fileChanges: FileChange[],
    fileContexts: Map<string, string>
): Promise<StageResult> {
    const findings: Finding[] = [];
    let inputTokens = 0;
    let outputTokens = 0;

    try {
        await processInBatches(
            fileChanges,
            BATCH_SIZE,
            async (batch) => {
                const messages: ChatCompletionMessageParam[] = [
                    { role: 'system', content: 'You are a meticulous senior code reviewer.' },
                    { role: 'user', content: buildPrompt(batch, fileContexts) },
                ];

                const { content, usage } = await openai.chatCompletion(messages, RESPONSE_SCHEMA);
                inputTokens += usage.input_tokens;
                outputTokens += usage.output_tokens;

                const parsed = ParsedResponseSchema.parse(JSON.parse(content));
                for (const f of parsed.findings) {
                    findings.push({
                        ...f,
                        stage: STAGE,
                        verification_status: f.verification_status ?? 'unverified',
                    });
                }
            },
            (completed, total) => {
                logger.debug(
                    'changed-file-analysis progress',
                    { stage: STAGE, completed, total }
                );
            }
        );
    } catch (error) {
        // A failure in one batch should not discard findings already collected.
        logger.error('changed-file-analysis failed', { error: String(error), stage: STAGE });
    }

    return {
        stage: STAGE,
        findings,
        metadata: { files_analysed: fileChanges.length, batches: Math.ceil(fileChanges.length / BATCH_SIZE) },
        tokenUsage: { input: inputTokens, output: outputTokens },
    };
}
