import { z } from 'zod';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import type { FileChange } from '../../github/types.js';
import { logger } from '../../../config/logger.js';
import type { OpenAIClient } from '../openai-client.js';
import {
    FindingSchema,
    TestAssessmentResultSchema,
    type Finding,
    type StageName,
    type StageResult,
    type TestAssessmentResult,
} from '../types.js';

const STAGE: StageName = 'test-coverage-analysis';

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
        test_assessment: {
            type: 'object',
            properties: {
                tests_reviewed: { type: 'number' },
                tests_executed: { type: 'number' },
                tests_passed: { type: 'number' },
                tests_failed: { type: 'number' },
                missing_scenarios: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            description: { type: 'string' },
                            file_path: { type: 'string' },
                        },
                        required: ['description'],
                        additionalProperties: false,
                    },
                },
                unexecuted_reasons: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            test_name: { type: 'string' },
                            reason: { type: 'string' },
                        },
                        required: ['test_name', 'reason'],
                        additionalProperties: false,
                    },
                },
                summary: { type: 'string' },
            },
            required: [
                'tests_reviewed',
                'tests_executed',
                'tests_passed',
                'tests_failed',
                'missing_scenarios',
                'unexecuted_reasons',
            ],
            additionalProperties: false,
        },
    },
    required: ['findings', 'test_assessment'],
    additionalProperties: false,
} as const;

const ParsedResponseSchema = z.object({
    findings: z.array(FindingSchema.omit({ id: true, stage: true })),
    test_assessment: TestAssessmentResultSchema,
});

function truncate(value: string | undefined, max: number): string {
    if (!value) return '';
    return value.length > max ? `${value.slice(0, max)}\n... (truncated)` : value;
}

/** Returns true for paths that look like test files. */
function isTestFile(path: string): boolean {
    return /(\.test\.|\.spec\.|__tests__|\/tests?\/)/i.test(path);
}

function buildPrompt(fileChanges: FileChange[]): string {
    const sourceFiles = fileChanges.filter((f) => !isTestFile(f.path));
    const testFiles = fileChanges.filter((f) => isTestFile(f.path));

    const render = (files: FileChange[]) =>
        files
            .map((f) => [
                `### File: ${f.path}`,
                `Change type: ${f.change_type} (+${f.additions}/-${f.deletions})`,
                '',
                '#### Diff',
                truncate(f.patch, MAX_PATCH_CHARS),
            ].join('\n'))
            .join('\n\n---\n\n');

    return [
        'You are an expert test engineer. Review the following changed source and test files and',
        'assess test coverage.',
        '',
        'Tasks:',
        '- Identify important behaviours in the changed source code that lack test coverage.',
        '- List concrete missing test scenarios (happy path, error handling, edge cases).',
        '- Report any test files that appear incomplete or that could not be meaningfully executed,',
        '  with a reason.',
        '- Provide counts of tests reviewed/executed/passed/failed to the extent you can infer them',
        '  from the diffs (use 0 when unknown).',
        '',
        'Rules:',
        '- Use category "test_coverage" for every finding.',
        '- Cite the source file path that needs a test.',
        '- Be specific about what each missing scenario should verify.',
        '',
        '## Changed Source Files',
        render(sourceFiles) || '(none)',
        '',
        '## Changed Test Files',
        render(testFiles) || '(none)',
    ].join('\n');
}

/**
 * Analyses test coverage for the PR, identifying missing test scenarios and
 * producing a {@link TestAssessmentResult} stored in the stage metadata.
 */
export async function analyzeTestCoverage(
    openai: OpenAIClient,
    fileChanges: FileChange[]
): Promise<StageResult> {
    const emptyAssessment: TestAssessmentResult = {
        tests_reviewed: 0,
        tests_executed: 0,
        tests_passed: 0,
        tests_failed: 0,
        missing_scenarios: [],
        unexecuted_reasons: [],
    };

    const empty: StageResult = {
        stage: STAGE,
        findings: [],
        metadata: { test_assessment: emptyAssessment },
        tokenUsage: { input: 0, output: 0 },
    };

    try {
        const messages: ChatCompletionMessageParam[] = [
            { role: 'system', content: 'You are a meticulous senior test engineer.' },
            { role: 'user', content: buildPrompt(fileChanges) },
        ];

        const { content, usage } = await openai.chatCompletion(messages, RESPONSE_SCHEMA);
        const parsed = ParsedResponseSchema.parse(JSON.parse(content));

        const findings: Finding[] = parsed.findings.map((f) => ({
            ...f,
            category: 'test_coverage',
            stage: STAGE,
            verification_status: f.verification_status ?? 'unverified',
        }));

        return {
            stage: STAGE,
            findings,
            metadata: { test_assessment: parsed.test_assessment },
            tokenUsage: { input: usage.input_tokens, output: usage.output_tokens },
        };
    } catch (error) {
        logger.error('test-coverage-analysis failed', { error: String(error), stage: STAGE });
        return empty;
    }
}
