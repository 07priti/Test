import { z } from 'zod';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import type { FileChange } from '../../github/types.js';
import { logger } from '../../../config/logger.js';
import type { OpenAIClient } from '../openai-client.js';
import { FindingSchema, type Finding, type StageName, type StageResult } from '../types.js';

const STAGE: StageName = 'breaking-change-analysis';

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
 * Renders the caller map into a compact, prompt-friendly listing. Only entries
 * that have at least one caller are included to keep the prompt focused.
 */
function renderCallerMap(callerMap: Map<string, string[]>): string {
    const lines: string[] = [];
    for (const [fn, callers] of callerMap.entries()) {
        if (callers.length === 0) continue;
        lines.push(`- ${fn}() is referenced in: ${callers.join(', ')}`);
    }
    return lines.length > 0 ? lines.join('\n') : '(no known callers found)';
}

function buildPrompt(fileChanges: FileChange[], callerMap: Map<string, string[]>): string {
    const sections = fileChanges
        .filter((f) => f.patch)
        .map((f) => [
            `### File: ${f.path}`,
            `Change type: ${f.change_type} (+${f.additions}/-${f.deletions})`,
            '',
            '#### Diff',
            truncate(f.patch, MAX_PATCH_CHARS),
        ].join('\n'))
        .join('\n\n---\n\n');

    return [
        'You are an expert API and compatibility reviewer. Identify BREAKING CHANGES introduced by',
        'the following diffs: removed or renamed public functions/methods/classes, changed function',
        'signatures, altered return types, removed fields, changed error contracts, and any other',
        'change that would cause existing callers to fail.',
        '',
        'Use the provided caller map to assess the real-world impact of each change. A change to a',
        'symbol with many callers is more severe than one with none.',
        '',
        'Rules:',
        '- Use category "breaking_change" for every finding.',
        '- Set severity based on blast radius: "critical" for widely-used symbols, "high" for',
        '  moderately used, "medium"/"low" for narrow impact.',
        '- Cite the exact file path and, when possible, line numbers.',
        '- Explain in why_it_matters which callers are affected.',
        '',
        '## Caller Map',
        renderCallerMap(callerMap),
        '',
        '## Changed Files',
        sections || '(no diffs available)',
    ].join('\n');
}

/**
 * Analyses the PR for breaking changes, using the caller map to gauge the
 * impact of each change on existing call sites.
 */
export async function analyzeBreakingChanges(
    openai: OpenAIClient,
    fileChanges: FileChange[],
    callerMap: Map<string, string[]>
): Promise<StageResult> {
    const empty: StageResult = {
        stage: STAGE,
        findings: [],
        metadata: {},
        tokenUsage: { input: 0, output: 0 },
    };

    try {
        const messages: ChatCompletionMessageParam[] = [
            { role: 'system', content: 'You are a meticulous senior code reviewer.' },
            { role: 'user', content: buildPrompt(fileChanges, callerMap) },
        ];

        const { content, usage } = await openai.chatCompletion(messages, RESPONSE_SCHEMA);
        const parsed = ParsedResponseSchema.parse(JSON.parse(content));

        const findings: Finding[] = parsed.findings.map((f) => ({
            ...f,
            category: 'breaking_change',
            stage: STAGE,
            verification_status: f.verification_status ?? 'unverified',
        }));

        return {
            stage: STAGE,
            findings,
            metadata: { files_analysed: fileChanges.length },
            tokenUsage: { input: usage.input_tokens, output: usage.output_tokens },
        };
    } catch (error) {
        logger.error('breaking-change-analysis failed', { error: String(error), stage: STAGE });
        return empty;
    }
}
