<!-- Sync Impact Report
Version: 0.0.0 → 1.0.0
Modified principles: (initial creation)
Added sections: Core Principles, Evidence-Based Review, Development Workflow
Removed sections: none
Follow-up TODOs: none
-->

# AI PR Code Reviewer Constitution

## Core Principles

### I. Evidence-Based Review (NON-NEGOTIABLE)
Every finding MUST be backed by concrete code evidence from the actual source.
The reviewer MUST NOT fabricate bugs, invent file names, line numbers, or code
behavior. If something cannot be verified from available code, it MUST be
explicitly marked as "unverified" rather than reported as a confirmed defect.
Accuracy is prioritized over the number of reported issues.

**Rationale**: A code reviewer that produces false positives loses developer
trust immediately. Every finding must be actionable and verifiable.

### II. Deep Context Analysis
The reviewer MUST NOT review only changed lines in isolation. For every
significant change, it MUST inspect related functions, callers, dependencies,
and base branch source code to understand full impact. Hypothetical issues
without supporting evidence from actual code are prohibited.

**Rationale**: Shallow diff-only reviews miss breaking changes, missed edge
cases, and integration issues that only become visible with broader context.

### III. Modular Architecture
The system MUST be organized into independent, testable modules: GitHub
integration, PR analysis, AI review engine, impact analysis, and reporting.
Each module MUST have a clear interface and be independently testable. New
review capabilities MUST be addable without modifying existing modules.

**Rationale**: Modularity enables incremental development, easier testing, and
the ability to extend the reviewer with new analysis types.

### IV. Structured AI Pipeline
AI interactions MUST use structured JSON responses with defined schemas. The
review pipeline MUST be divided into discrete stages (requirement analysis,
changed file analysis, dependency analysis, breaking change analysis, bug
detection, security analysis, test coverage analysis, final deduplication).
Each stage MUST produce typed, validated output before passing to the next.

**Rationale**: Structured pipelines are debuggable, testable, and allow
individual stages to be improved or replaced independently.

### V. Read-Only Operation
The reviewer MUST NEVER modify the repository being reviewed. It MUST NOT push
commits, merge PRs, post review comments, or make any write operations to the
target repository. All output is limited to generated reports.

**Rationale**: A code reviewer that modifies code defeats its purpose and
introduces risk. The reviewer's role is to inform, not to act.

## Security & Reliability Requirements

- All external API calls (GitHub, OpenAI) MUST implement retry with exponential
  backoff for transient failures.
- GitHub API rate limits MUST be respected; the system MUST handle 429
  responses gracefully.
- Sensitive configuration (API keys, tokens) MUST be loaded from environment
  variables, never hardcoded.
- Large PRs MUST be processed in controlled batches to avoid exceeding AI
  context limits.
- Token usage and review cost MUST be tracked per review session.
- The system MUST handle AI API failures gracefully without crashing the
  review process.

## Development Workflow

- TypeScript strict mode is required for all backend and frontend code.
- Zod validation MUST be used for all external input (API requests, AI
  responses, GitHub payloads).
- Tests MUST cover: valid/invalid inputs, API failure scenarios, edge cases
  (empty PRs, large PRs, deleted/renamed files), and duplicate finding
  detection.
- Each development phase MUST be completed and tested before proceeding to
  the next phase.
- Code MUST follow consistent patterns within each module; deviations require
  justification.

## Governance

This constitution supersedes all other development practices for this project.
Amendments require:
1. Documentation of the change and rationale
2. Version increment following semantic versioning (MAJOR.MINOR.PATCH)
3. Update to the Last Amended date
4. Review of all existing code for compliance with amended principles

All implementation decisions MUST be checked against these principles.
Complexity additions MUST be justified in the Complexity Tracking section of
the implementation plan.

**Version**: 1.0.0 | **Ratified**: 2026-12-09 | **Last Amended**: 2026-12-09
