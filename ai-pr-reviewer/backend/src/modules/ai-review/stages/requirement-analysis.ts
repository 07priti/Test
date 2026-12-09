import { z } from 'zod';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import type { FileChange } from '../../github/types.js';
import { logger } from '../../../config/logger.js';
import type { OpenAIClient } from '../openai-client.js';
import {
    FindingSchema,
    RequirementCheckResultSchema,
    type Finding,
    type StageName,
    type StageResult,
} from '../types.js';

const STAGE: StageName = 'requirement-analysis';

/**
 * Response schema for the requirement-analysis stage. The AI returns both a
 * list of requirement checks and any findings (e.g. missing requirements).
 */
const RESPONSE_SCHEMA = {
    type: 'object',
    properties: {
        requirement_checks: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    requirement_text: { type: 'string' },
                    status: { type: 'string', enum: ['implemented', 'partial', 'missing'] },
                    evidence: { type: 'string' },
                    file_path: { type: 'string' },
                    notes: { type: 'string' },
                },
                required: ['requirement_text', 'status'],
                additionalProperties: false,
            },
        },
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
    required: ['requirement_checks', 'findings'],
    additionalProperties: false,
} as const;

const ParsedResponseSchema = z.object({
    requirement_checks: z.array(RequirementCheckResultSchema),
    findings: z.array(FindingSchema.omit({ id: true, stage: true })),
});

/**
 * Builds the prompt for the requirement-analysis stage.
 */
function buildPrompt(prDescription: string, fileChanges: FileChange[]): string {
    const fileList = fileChanges
        .map((f) => `- ${f.path} (${f.change_type}, +${f.additions}/-${f.deletions})`)
        .join('\n');

    return [
        'You are an expert software reviewer. Your task is to extract the explicit and implicit',
        'requirements stated in the pull request description, then assess whether each requirement',
        'is implemented by the changed files.',
        '',
        '## Pull Request Description',
        prDescription || '(no description provided)',
        '',
        '## Changed Files',
        fileList || '(no files listed)',
        '',
        'For each requirement you identify:',
        '- Quote or paraphrase the requirement text.',
        '- Mark its status as "implemented", "partial", or "missing".',
        '- Provide evidence (a file path and/or a short code excerpt) when available.',
        '',
        'Also report any findings where a requirement is missing or only partially implemented.',
        'Use category "missing_requirement" for those findings. Be precise and avoid speculation.',
    ].join('\n');
}

/**
 * Analyses the PR description against the changed files to verify that every
 * stated requirement is actually implemented.
 *
 * Returns a {@link StageResult} whose `metadata.requirement_checks` holds the
 * per-requirement assessment and whose `findings` lists any gaps. On failure
 * the stage degrades gracefully to an empty result rather than throwing.
 */
export async function analyzeRequirements(
    openai: OpenAIClient,
    prDescription: string,
    fileChanges: FileChange[]
): Promise<StageResult> {
    const empty: StageResult = {
        stage: STAGE,
        findings: [],
        metadata: { requirement_checks: [] },
        tokenUsage: { input: 0, output: 0 },
    };

    try {
        const messages: ChatCompletionMessageParam[] = [
            { role: 'system', content: 'You are a meticulous senior code reviewer.' },
            { role: 'user', content: buildPrompt(prDescription, fileChanges) },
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
            metadata: { requirement_checks: parsed.requirement_checks },
            tokenUsage: { input: usage.input_tokens, output: usage.output_tokens },
        };
    } catch (error) {
        logger.error('requirement-analysis failed', { error: String(error), stage: STAGE });
        return empty;
    }
}
