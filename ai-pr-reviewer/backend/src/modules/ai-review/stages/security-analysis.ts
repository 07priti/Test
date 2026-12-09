import { z } from 'zod';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import type { FileChange } from '../../github/types.js';
import { logger } from '../../../config/logger.js';
import type { OpenAIClient } from '../openai-client.js';
import { FindingSchema, type Finding, type StageName, type StageResult } from '../types.js';

const STAGE: StageName = 'security-analysis';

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

function buildPrompt(fileChanges: FileChange[]): string {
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
        'You are a senior application-security reviewer. Identify security vulnerabilities introduced',
        'by the following diffs. Focus on:',
        '- Injection (SQL, command, NoSQL, template/LDAP)',
        '- Authentication and authorization bypasses',
        '- Hardcoded secrets, credentials, or API keys',
        '- Insecure access control / missing permission checks',
        '- Insecure deserialization, path traversal, SSRF',
        '- Sensitive data exposure in logs or error messages',
        '- Weak cryptography or misuse of crypto primitives',
        '',
        'Rules:',
        '- Use category "security" for every finding.',
        '- Assign severity based on exploitability and impact (OWASP-style).',
        '- Provide a concrete trigger_scenario describing how an attacker could exploit it.',
        '- Cite exact file paths and line numbers where possible.',
        '- Only report issues justified by the shown code; do not speculate.',
        '',
        '## Changed Files',
        sections || '(no diffs available)',
    ].join('\n');
}

/**
 * Analyses the PR for security vulnerabilities such as injection, auth bypass,
 * secret exposure, and access-control flaws.
 */
export async function analyzeSecurity(
    openai: OpenAIClient,
    fileChanges: FileChange[]
): Promise<StageResult> {
    const empty: StageResult = {
        stage: STAGE,
        findings: [],
        metadata: {},
        tokenUsage: { input: 0, output: 0 },
    };

    try {
        const messages: ChatCompletionMessageParam[] = [
            { role: 'system', content: 'You are a meticulous senior security engineer.' },
            { role: 'user', content: buildPrompt(fileChanges) },
        ];

        const { content, usage } = await openai.chatCompletion(messages, RESPONSE_SCHEMA);
        const parsed = ParsedResponseSchema.parse(JSON.parse(content));

        const findings: Finding[] = parsed.findings.map((f) => ({
            ...f,
            category: 'security',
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
        logger.error('security-analysis failed', { error: String(error), stage: STAGE });
        return empty;
    }
}
