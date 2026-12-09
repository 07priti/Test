# Architecture — AI PR Code Reviewer

## Overview

The system follows a modular monolith architecture with clear separation between data fetching, analysis, AI processing, and reporting. All modules communicate through well-defined TypeScript interfaces.

```
┌─────────────────────────────────────────────────────────────────────┐
│                        React Frontend (Vite)                        │
│   Dashboard → PrUrlInput → ReviewDetail → FindingsList/Verdict     │
└──────────────────────────────┬──────────────────────────────────────┘
                               │ HTTP /api (proxied)
┌──────────────────────────────▼──────────────────────────────────────┐
│                     Express.js Backend (Node 20)                    │
│                                                                     │
│  ┌─────────┐    ┌──────────────┐    ┌─────────────────────────┐    │
│  │ Routes  │───▶│   Services   │───▶│      Modules            │    │
│  │         │    │              │    │                         │    │
│  │ /reviews│    │ ReviewService│    │ ┌─────────┐ ┌────────┐ │    │
│  │ /health │    │ SessionSvc   │    │ │ GitHub  │ │  PR    │ │    │
│  │         │    │ FindingSvc   │    │ │ Client  │ │Analyzer│ │    │
│  └─────────┘    └──────────────┘    │ └─────────┘ └────────┘ │    │
│                                     │ ┌─────────┐ ┌────────┐ │    │
│  ┌─────────────┐                    │ │Code Anal│ │AI Rev  │ │    │
│  │ Middleware  │                    │ │ysis     │ │Pipeline│ │    │
│  │ validate    │                    │ └─────────┘ └────────┘ │    │
│  │ error-handl │                    │ ┌─────────┐ ┌────────┐ │    │
│  │ request-log │                    │ │Impact   │ │Reports │ │    │
│  └─────────────┘                    │ │Analysis │ │        │ │    │
│                                     │ └─────────┘ └────────┘ │    │
│                                     └─────────────────────────┘    │
└──────────────────────────────┬──────────────────────────────────────┘
                               │
              ┌────────────────┼────────────────┐
              ▼                ▼                ▼
     ┌──────────────┐  ┌─────────────┐  ┌─────────────┐
     │   SQLite     │  │  GitHub API │  │  OpenAI API │
     │(better-sqlite3)│ │  (Octokit)  │  │  (GPT-4o)   │
     └──────────────┘  └─────────────┘  └─────────────┘
```

## Module Responsibilities

### GitHub Module (`modules/github/`)
- **GithubClient**: Wraps Octokit with retry logic, rate limit handling, pagination
- **PrFetcher**: Fetches complete PR data (metadata, files, commits, diff)
- **DiffParser**: Parses unified diff format into structured hunks, extracts changed functions

### Pull Requests Module (`modules/pull-requests/`)
- **UrlParser**: Validates and parses GitHub PR URLs
- **PrAnalyzer**: Orchestrates PR data collection + file context fetching + caller mapping

### Code Analysis Module (`modules/code-analysis/`)
- **FileContext**: Fetches full file content at base branch for context
- **CallerTracer**: Builds map of which files call functions in changed files

### AI Review Module (`modules/ai-review/`)
- **OpenAIClient**: Wraps OpenAI SDK with structured outputs, retry, token tracking
- **ReviewPipeline**: Sequentially executes 8 analysis stages
- **Stages**: Each stage is an independent function that takes context and returns findings

### Impact Analysis Module (`modules/impact-analysis/`)
- **BreakingChanges**: Identifies API contract changes, removed exports, schema changes
- **EdgeCases**: Identifies unhandled edge cases in modified code

### Reports Module (`modules/reports/`)
- **ReportGenerator**: Assembles final report from all stage results
- **Verdict**: Determines merge readiness based on findings severity

## Data Flow

```
1. User submits PR URL
       │
       ▼
2. POST /api/reviews → creates session (status: pending)
       │
       ▼
3. ReviewService.startReview() (async, non-blocking)
       │
       ├── 3a. Parse URL → {owner, repo, prNumber}
       ├── 3b. Fetch PR data via GitHub API
       ├── 3c. Fetch file contexts (up to 20 files)
       ├── 3d. Build caller map
       │
       ▼
4. ReviewPipeline.run(context)
       │
       ├── Stage 1: Requirement Analysis
       ├── Stage 2: Changed File Analysis (batched by 10)
       ├── Stage 3: Dependency Analysis
       ├── Stage 4: Breaking Change Analysis
       ├── Stage 5: Bug Detection
       ├── Stage 6: Security Analysis
       ├── Stage 7: Test Coverage Analysis
       └── Stage 8: Final Deduplication
       │
       ▼
5. ReportGenerator.assemble(results)
       │
       ├── Determine verdict
       ├── Calculate summary stats
       └── Build structured report
       │
       ▼
6. Persist to SQLite
       │
       ├── review_sessions (update status, summary)
       ├── findings (bulk insert)
       ├── requirement_checks (bulk insert)
       └── test_assessments (insert)
       │
       ▼
7. Frontend polls GET /api/reviews/:id
       │
       └── Returns completed report when ready
```

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| Sequential pipeline stages | Simpler debugging, easier progress tracking, sufficient for MVP |
| Batch size 10 for file analysis | Balances context window limits vs. API call count |
| Structured outputs (JSON Schema) | Guarantees parseable responses, eliminates regex parsing |
| Fire-and-forget review execution | API responds immediately, user polls for results |
| Per-stage prompts | Each stage focuses on one concern, improves accuracy |
| Jaccard similarity dedup | Catches near-duplicate findings across stages |
| Conservative verdict default | Medium/low findings alone don't block merge |

## Error Handling Strategy

- **GitHub API**: Retry with exponential backoff (3 attempts), circuit breaker on sustained failures
- **OpenAI API**: Retry with backoff (3 attempts), timeout per call (60s)
- **Individual stages**: Failure doesn't crash pipeline; marked as incomplete, verdict becomes `review_incomplete`
- **Database**: Single shared SQLite connection (WAL mode) with foreign keys enforced
- **API layer**: Centralized error handler returns structured JSON errors

## Security Considerations

- GitHub token stored in environment variable, never logged
- OpenAI API key in environment variable only
- Input validation via Zod on all API endpoints
- No user-generated content rendered without sanitization
- Rate limiting on API endpoints (planned)
- Read-only access to reviewed repositories
