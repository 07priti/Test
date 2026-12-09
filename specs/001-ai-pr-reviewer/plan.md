# Implementation Plan: AI PR Code Reviewer

**Branch**: `001-ai-pr-reviewer` | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-ai-pr-reviewer/spec.md`

## Summary

Build an AI-powered GitHub Pull Request Code Reviewer that accepts a PR URL,
fetches complete PR data from GitHub, runs a multi-stage AI review pipeline
(requirement validation, breaking change detection, bug/edge case detection,
security review, test coverage analysis), and generates a structured report with
findings, requirement verification, and a merge recommendation. The system
consists of an Express.js + TypeScript backend, a React + TypeScript frontend
dashboard, PostgreSQL for persistence, and OpenAI API for AI analysis.

## Technical Context

**Language/Version**: TypeScript 5.x (Node.js 20 LTS backend, React 18 frontend)

**Primary Dependencies**:
- Backend: Express.js, Octokit (GitHub API), OpenAI SDK, Zod, pg (PostgreSQL), Winston (logging)
- Frontend: React 18, React Router, Axios, Tailwind CSS
- Shared: TypeScript, Zod schemas

**Storage**: PostgreSQL 16 (review sessions, findings, requirement checks, test assessments)

**Testing**: Vitest (unit + integration), Supertest (API testing)

**Target Platform**: Linux server (Docker container), browser (frontend)

**Project Type**: Web application (backend API + frontend dashboard)

**Performance Goals**:
- PRs < 20 files: review completes in < 5 minutes
- PRs < 100 files: review completes in < 15 minutes
- Dashboard loads results in < 2 seconds
- API response time < 500ms for non-review endpoints

**Constraints**:
- Must respect GitHub API rate limits (5000 req/hour authenticated)
- Must not exceed AI context window (batch processing required)
- Must never modify the reviewed repository
- All secrets via environment variables only

**Scale/Scope**: Single-server deployment, supports concurrent reviews (max 5), stores unlimited review history

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Evidence-Based Review | ✅ PASS | Pipeline design enforces evidence requirements; unverified items explicitly marked |
| II. Deep Context Analysis | ✅ PASS | Impact analysis module fetches base branch source and traces callers |
| III. Modular Architecture | ✅ PASS | 6 independent modules with clear interfaces |
| IV. Structured AI Pipeline | ✅ PASS | 8 discrete stages with Zod-validated JSON schemas |
| V. Read-Only Operation | ✅ PASS | No write operations to target repo; all output is reports |
| Security & Reliability | ✅ PASS | Retry/backoff, rate limit handling, env-based secrets, batch processing |
| Development Workflow | ✅ PASS | TypeScript strict, Zod validation, phased development |

## Project Structure

### Documentation (this feature)

```text
specs/001-ai-pr-reviewer/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   └── api.md           # REST API contract
└── tasks.md             # Phase 2 output (/speckit-tasks)
```

### Source Code (repository root)

```text
ai-pr-reviewer/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.ts               # Environment variable loading & validation
│   │   │   ├── database.ts          # PostgreSQL connection pool
│   │   │   └── logger.ts            # Winston logger configuration
│   │   ├── modules/
│   │   │   ├── github/
│   │   │   │   ├── github-client.ts     # Octokit wrapper with retry/rate-limit
│   │   │   │   ├── pr-fetcher.ts        # Fetch PR metadata, commits, files
│   │   │   │   ├── diff-parser.ts       # Parse diffs, handle pagination
│   │   │   │   └── types.ts             # GitHub API type definitions
│   │   │   ├── pull-requests/
│   │   │   │   ├── url-parser.ts        # Extract owner/repo/PR# from URL
│   │   │   │   ├── pr-analyzer.ts       # Orchestrate PR data collection
│   │   │   │   └── types.ts
│   │   │   ├── code-analysis/
│   │   │   │   ├── file-context.ts      # Fetch related source files
│   │   │   │   ├── caller-tracer.ts     # Trace function usage across codebase
│   │   │   │   └── types.ts
│   │   │   ├── ai-review/
│   │   │   │   ├── pipeline.ts          # Multi-stage review orchestrator
│   │   │   │   ├── stages/
│   │   │   │   │   ├── requirement-analysis.ts
│   │   │   │   │   ├── changed-file-analysis.ts
│   │   │   │   │   ├── dependency-analysis.ts
│   │   │   │   │   ├── breaking-change-analysis.ts
│   │   │   │   │   ├── bug-detection.ts
│   │   │   │   │   ├── security-analysis.ts
│   │   │   │   │   ├── test-coverage-analysis.ts
│   │   │   │   │   └── final-deduplication.ts
│   │   │   │   ├── openai-client.ts     # OpenAI API wrapper with retry
│   │   │   │   ├── token-tracker.ts     # Track token usage per session
│   │   │   │   └── types.ts             # Finding, StageResult schemas
│   │   │   ├── impact-analysis/
│   │   │   │   ├── breaking-changes.ts  # Detect API/schema/auth changes
│   │   │   │   ├── edge-cases.ts        # Identify edge case risks
│   │   │   │   └── types.ts
│   │   │   └── reports/
│   │   │       ├── report-generator.ts  # Assemble final report
│   │   │       ├── verdict.ts           # Determine merge verdict
│   │   │       └── types.ts
│   │   ├── services/
│   │   │   ├── review-service.ts        # High-level review orchestration
│   │   │   ├── session-service.ts       # CRUD for review sessions
│   │   │   └── finding-service.ts       # Query/findings management
│   │   ├── prompts/
│   │   │   ├── requirement-analysis.ts
│   │   │   ├── changed-file-analysis.ts
│   │   │   ├── breaking-change.ts
│   │   │   ├── bug-detection.ts
│   │   │   ├── security-analysis.ts
│   │   │   ├── test-coverage.ts
│   │   │   └── deduplication.ts
│   │   ├── middleware/
│   │   │   ├── error-handler.ts
│   │   │   ├── request-logger.ts
│   │   │   └── validate.ts              # Zod validation middleware
│   │   ├── utils/
│   │   │   ├── retry.ts                 # Exponential backoff utility
│   │   │   ├── batch.ts                 # Batch processing helper
│   │   │   └── sanitize.ts             # Input sanitization
│   │   ├── routes/
│   │   │   ├── reviews.ts               # POST /api/reviews, GET /api/reviews/:id
│   │   │   ├── findings.ts              # GET /api/reviews/:id/findings
│   │   │   └── health.ts                # GET /api/health
│   │   ├── db/
│   │   │   ├── migrations/
│   │   │   │   └── 001-initial.sql
│   │   │   └── seed.ts
│   │   ├── app.ts                       # Express app setup
│   │   └── server.ts                    # Entry point
│   ├── tests/
│   │   ├── unit/
│   │   ├── integration/
│   │   └── fixtures/
│   ├── package.json
│   ├── tsconfig.json
│   ├── vitest.config.ts
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── PrUrlInput.tsx
│   │   │   ├── ReviewProgress.tsx
│   │   │   ├── FindingsList.tsx
│   │   │   ├── FindingCard.tsx
│   │   │   ├── RequirementTable.tsx
│   │   │   ├── TestResults.tsx
│   │   │   ├── VerdictBanner.tsx
│   │   │   └── ReviewHistory.tsx
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── ReviewDetail.tsx
│   │   │   └── History.tsx
│   │   ├── services/
│   │   │   ├── api.ts                   # Axios client
│   │   │   └── types.ts                 # Shared type definitions
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── index.html
├── docs/
│   └── architecture.md
├── docker-compose.yml
├── Dockerfile.backend
├── Dockerfile.frontend
└── README.md
```

**Structure Decision**: Web application with separate backend and frontend
directories. Backend uses modular structure with 6 domain modules matching the
constitution's modularity requirement. Frontend uses component-based React with
page routing. Shared types are defined in each project's types files to avoid
cross-project import complexity.

[Extract from feature spec: primary requirement + technical approach from research]

## Technical Context

<!--
  ACTION REQUIRED: Replace the content in this section with the technical details
  for the project. The structure here is presented in advisory capacity to guide
  the iteration process.
-->

**Language/Version**: [e.g., Python 3.11, Swift 5.9, Rust 1.75 or NEEDS CLARIFICATION]

**Primary Dependencies**: [e.g., FastAPI, UIKit, LLVM or NEEDS CLARIFICATION]

**Storage**: [if applicable, e.g., PostgreSQL, CoreData, files or N/A]

**Testing**: [e.g., pytest, XCTest, cargo test or NEEDS CLARIFICATION]

**Target Platform**: [e.g., Linux server, iOS 15+, WASM or NEEDS CLARIFICATION]

**Project Type**: [e.g., library/cli/web-service/mobile-app/compiler/desktop-app or NEEDS CLARIFICATION]

**Performance Goals**: [domain-specific, e.g., 1000 req/s, 10k lines/sec, 60 fps or NEEDS CLARIFICATION]

**Constraints**: [domain-specific, e.g., <200ms p95, <100MB memory, offline-capable or NEEDS CLARIFICATION]

**Scale/Scope**: [domain-specific, e.g., 10k users, 1M LOC, 50 screens or NEEDS CLARIFICATION]

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

[Gates determined based on constitution file]

## Project Structure

### Documentation (this feature)

```text
specs/[###-feature]/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)
<!--
  ACTION REQUIRED: Replace the placeholder tree below with the concrete layout
  for this feature. Delete unused options and expand the chosen structure with
  real paths (e.g., apps/admin, packages/something). The delivered plan must
  not include Option labels.
-->

```text
# [REMOVE IF UNUSED] Option 1: Single project (DEFAULT)
src/
├── models/
├── services/
├── cli/
└── lib/

tests/
├── contract/
├── integration/
└── unit/

# [REMOVE IF UNUSED] Option 2: Web application (when "frontend" + "backend" detected)
backend/
├── src/
│   ├── models/
│   ├── services/
│   └── api/
└── tests/

frontend/
├── src/
│   ├── components/
│   ├── pages/
│   └── services/
└── tests/

# [REMOVE IF UNUSED] Option 3: Mobile + API (when "iOS/Android" detected)
api/
└── [same as backend above]

ios/ or android/
└── [platform-specific structure: feature modules, UI flows, platform tests]
```

**Structure Decision**: [Document the selected structure and reference the real
directories captured above]

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| [e.g., 4th project] | [current need] | [why 3 projects insufficient] |
| [e.g., Repository pattern] | [specific problem] | [why direct DB access insufficient] |
