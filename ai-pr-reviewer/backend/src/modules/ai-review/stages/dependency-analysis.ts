import { z } from 'zod';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import type { FileChange } from '../../github/types.js';
import { logger } from '../../../config/logger.js';
import type { OpenAIClient } from '../openai-client.js';
import { FindingSchema, type Finding, type StageName, type StageResult } from '../types.js';

const STAGE: StageName = 'dependency-analysis';

const MAX_PATCH_CHARS = 10_000;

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
 * Renders the caller map, highlighting symbols that are referenced by files
 * outside the set of changed files — those are the cross-file dependencies
 * most likely to break.
 */
function renderCallerMap(callerMap: Map<string, string[]>, changedPaths: Set<string>): string {
    const lines: string[] = [];
    for (const [fn, callers] of callerMap.entries()) {
        if (callers.length === 0) continue;
        const external = callers.filter((c) => !changedPaths.has(c));
        const scope = external.length > 0 ? `external: ${external.join(', ')}` : 'internal only';
        lines.push(`- ${fn}() → ${scope}`);
    }
    return lines.length > 0 ? lines.join('\n') : '(no known callers found)';
}

function buildPrompt(fileChanges: FileChange[], callerMap: Map<string, string[]>): string {
    const changedPaths = new Set(fileChanges.map((f) => f.path));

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
        'You are an expert at analysing cross-file dependencies. The following files were changed in a',
        'pull request. Using the provided caller map, identify places where a change in one file could',
        'break behaviour in another file that is NOT part of this PR.',
        '',
        'Focus on:',
        '- Functions/classes whose contract changed and that are used elsewhere',
        '- Shared types or interfaces whose shape changed',
        '- Configuration, constants, or defaults that other modules depend on',
        '- Ordering/timing assumptions between modules',
        '',
        'Rules:',
        '- Use category "breaking_change" when the impact is a hard break, otherwise choose the most',
        '  fitting category (e.g. "bug", "edge_case").',
        '- In why_it_matters, name the specific dependent file(s) that are affected.',
        '- Cite the file path being changed and, when possible, line numbers.',
        '- Only report issues justified by the shown code and caller map; do not speculate.',
        '',
        '## Cross-File Caller Map',
        renderCallerMap(callerMap, changedPaths),
        '',
        '## Changed Files',
        sections || '(no diffs available)',
    ].join('\n');
}

/**
 * Analyses cross-file dependencies to surface potential breakage in files that
 * are not themselves part of the PR but depend on the changed code.
 */
export async function analyzeDependencies(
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
        logger.error('dependency-analysis failed', { error: String(error), stage: STAGE });
        return empty;
    }
}
