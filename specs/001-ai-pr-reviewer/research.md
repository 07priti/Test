# Research: AI PR Code Reviewer

**Date**: 2026-12-09

## Decisions

### D1: GitHub API Client — Octokit vs Raw REST

**Decision**: Use Octokit (GitHub's official TypeScript SDK)

**Rationale**: Octokit provides built-in rate limit handling, automatic
pagination, typed responses, and retry logic. It eliminates boilerplate for
handling GitHub's complex API surface (conditional requests, secondary rate
limits, etc.).

**Alternatives considered**:
- Raw `fetch`/`axios`: More control but requires manual pagination, rate limit
  header parsing, and error handling for every endpoint.
- `@octokit/rest` only: Octokit is a superset that includes plugins for
  pagination and retry.

### D2: AI Response Parsing — Structured Outputs vs JSON Mode

**Decision**: Use OpenAI structured outputs (JSON schema enforcement) with Zod
validation as a safety net

**Rationale**: Structured outputs guarantee valid JSON matching the provided
schema. Zod validation catches any edge cases where the model produces
unexpected values. This dual approach ensures pipeline stages never receive
malformed data.

**Alternatives considered**:
- JSON mode + manual parsing: Less reliable, requires more error handling.
- Function calling: Overkill for single-response analysis; structured outputs
  are simpler and more direct.

### D3: Database — PostgreSQL vs MongoDB

**Decision**: PostgreSQL 16

**Rationale**: The data model is relational (sessions → findings → requirement
checks). PostgreSQL provides ACID transactions, JSONB for flexible finding
metadata, and mature tooling. The user specified "PostgreSQL or MongoDB" and
the relational nature of the data favors PostgreSQL.

**Alternatives considered**:
- MongoDB: Would work but adds complexity for relational queries (e.g., "all
  critical findings across all reviews in repo X"). No significant advantage
  for this use case.

### D4: Batch Processing Strategy for Large PRs

**Decision**: Process files in batches of 10 per AI call, with a maximum of
50 files per review stage. Files exceeding the batch limit are chunked by
function/class boundaries when possible.

**Rationale**: Most AI models have 128K+ context windows. A batch of 10 files
with ~200 lines each plus prompt overhead stays well within limits while
maintaining enough context for cross-file analysis. Batches are processed
sequentially to maintain ordering and allow early termination on critical
findings.

**Alternatives considered**:
- Single large context: Fails for PRs > 30 files.
- Per-file processing: Loses cross-file context needed for dependency analysis.

### D5: Frontend State Management

**Decision**: React Query (TanStack Query) for server state, React useState/useReducer for local state

**Rationale**: Reviews are long-running async operations. React Query handles
polling for review progress, caching of review results, and automatic
refetching. Local UI state (form inputs, expanded/collapsed findings) uses
standard React hooks.

**Alternatives considered**:
- Redux: Overkill for this scale; adds boilerplate without benefit.
- Server-sent events for progress: More complex infrastructure; polling every
  3 seconds is sufficient for review progress updates.

### D6: Error Handling & Retry Strategy

**Decision**: Custom retry utility with exponential backoff (base 2s, max 60s,
3 retries) for all external API calls. Circuit breaker pattern for AI API —
after 5 consecutive failures, pause AI calls for 60 seconds.

**Rationale**: GitHub API returns 429 with `Retry-After` headers; OpenAI API
returns 429/500 under load. Exponential backoff with jitter prevents thundering
herd. Circuit breaker prevents cascading failures during AI outages.

**Alternatives considered**:
- `p-retry` library: Good but less configurable for custom backoff strategies.
- No retry: Unacceptable for production reliability.

### D7: Prompt Engineering Approach

**Decision**: System prompts define role and constraints; user prompts contain
structured code context. Each stage has a dedicated prompt template with
explicit output schema. Prompts include few-shot examples for consistent
severity calibration.

**Rationale**: Separate prompts per stage keep each AI call focused and reduce
hallucination risk. Explicit output schemas ensure parseable responses.
Few-shot examples calibrate what "Critical" vs "Medium" means consistently.

**Alternatives considered**:
- Single mega-prompt: Too long, confuses the model, harder to debug.
- Chain-of-thought only: Less structured output, harder to validate.
