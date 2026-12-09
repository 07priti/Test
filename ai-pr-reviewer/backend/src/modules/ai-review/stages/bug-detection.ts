import { z } from 'zod';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import type { FileChange } from '../../github/types.js';
import { logger } from '../../../config/logger.js';
import { processInBatches } from '../../../utils/batch.js';
import type { OpenAIClient } from '../openai-client.js';
import { FindingSchema, type Finding, type StageName, type StageResult } from '../types.js';

const STAGE: StageName = 'bug-detection';

const BATCH_SIZE = 10;
const MAX_CONTEXT_CHARS = 8_000;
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

function renderBatch(batch: FileChange[], fileContexts: Map<string, string>): string {
    return batch
        .map((file) => {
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
        })
        .join('\n\n---\n\n');
}

function buildPrompt(batch: FileChange[], fileContexts: Map<string, string>): string {
    return [
        'You are an expert at finding subtle correctness bugs. Review the following changed files',
        'and focus specifically on:',
        '- Null / undefined handling and missing null checks',
        '- Input validation gaps',
        '- Race conditions and concurrency issues',
        '- Async/await mistakes (unhandled promises, missing await, swallowed rejections)',
        '- Off-by-one errors, incorrect loop bounds, and wrong operators',
        '- Resource leaks (unclosed handles, missing cleanup)',
        '',
        'Rules:',
        '- Use category "bug" for definite correctness defects and "edge_case" for unhandled',
        '  boundary or exceptional inputs.',
        '- Describe a concrete trigger_scenario that would cause the bug to manifest.',
        '- Cite exact file paths and line numbers where possible.',
        '- Only report issues justified by the shown code; do not speculate.',
        '',
        '## Changed Files',
        renderBatch(batch, fileContexts),
    ].join('\n');
}

/**
 * Detects correctness bugs and edge cases in the changed files, processing
 * them in batches. Findings are tagged with category "bug" or "edge_case".
 */
export async function detectBugs(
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
                    // Normalise the category to one of the two allowed values.
                    const category = f.category === 'edge_case' ? 'edge_case' : 'bug';
                    findings.push({
                        ...f,
                        category,
                        stage: STAGE,
                        verification_status: f.verification_status ?? 'unverified',
                    });
                }
            }
        );
    } catch (error) {
        logger.error('bug-detection failed', { error: String(error), stage: STAGE });
    }

    return {
        stage: STAGE,
        findings,
        metadata: { files_analysed: fileChanges.length },
        tokenUsage: { input: inputTokens, output: outputTokens },
    };
}
