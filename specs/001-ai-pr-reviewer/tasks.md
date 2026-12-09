# Tasks: AI PR Code Reviewer

**Input**: Design documents from `/specs/001-ai-pr-reviewer/`

**Prerequisites**: plan.md (required), spec.md (required), research.md, data-model.md, contracts/api.md

**Tests**: Included — feature specification requires comprehensive test coverage (Section 8)

**Organization**: Tasks grouped by user story for independent implementation and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization, tooling, and basic structure

- [X] T001 Create project directory structure per plan.md (ai-pr-reviewer/backend, ai-pr-reviewer/frontend, docs/)
- [X] T002 Initialize backend Node.js + TypeScript project with Express, Octokit, OpenAI SDK, Zod, pg, Winston in ai-pr-reviewer/backend/package.json
- [X] T003 Initialize frontend React + TypeScript project with Vite, React Router, Axios, Tailwind CSS in ai-pr-reviewer/frontend/package.json
- [X] T004 [P] Configure TypeScript strict mode in ai-pr-reviewer/backend/tsconfig.json and ai-pr-reviewer/frontend/tsconfig.json
- [X] T005 [P] Configure Vitest for backend testing in ai-pr-reviewer/backend/vitest.config.ts
- [X] T006 [P] Create .env.example with DATABASE_URL, GITHUB_TOKEN, OPENAI_API_KEY, PORT in ai-pr-reviewer/backend/.env.example
- [X] T007 [P] Create docker-compose.yml with PostgreSQL 16 service in ai-pr-reviewer/docker-compose.yml
- [X] T008 [P] Create .gitignore for Node.js/TypeScript project in ai-pr-reviewer/.gitignore

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T009 Implement environment configuration loader with Zod validation in ai-pr-reviewer/backend/src/config/env.ts
- [X] T010 Implement PostgreSQL connection pool in ai-pr-reviewer/backend/src/config/database.ts
- [X] T011 [P] Implement Winston logger configuration in ai-pr-reviewer/backend/src/config/logger.ts
- [X] T012 [P] Implement retry utility with exponential backoff in ai-pr-reviewer/backend/src/utils/retry.ts
- [X] T013 [P] Implement batch processing helper in ai-pr-reviewer/backend/src/utils/batch.ts
- [X] T014 [P] Implement error handler middleware in ai-pr-reviewer/backend/src/middleware/error-handler.ts
- [X] T015 [P] Implement request logging middleware in ai-pr-reviewer/backend/src/middleware/request-logger.ts
- [X] T016 [P] Implement Zod validation middleware in ai-pr-reviewer/backend/src/middleware/validate.ts
- [X] T017 Create initial database migration (ReviewSession, Finding, RequirementCheck, TestAssessment tables) in ai-pr-reviewer/backend/src/db/migrations/001-initial.sql
- [X] T018 Implement Express app setup with middleware chain and route registration in ai-pr-reviewer/backend/src/app.ts
- [X] T019 Implement server entry point with graceful shutdown in ai-pr-reviewer/backend/src/server.ts
- [X] T020 [P] Implement health check endpoint in ai-pr-reviewer/backend/src/routes/health.ts

**Checkpoint**: Foundation ready — server starts, connects to DB, health check works

---

## Phase 3: User Story 1 - Submit a PR for Review (Priority: P1) 🎯 MVP

**Goal**: Accept a PR URL, fetch all PR data from GitHub, run the multi-stage AI review pipeline, and generate a complete report with verdict.

**Independent Test**: POST a valid PR URL to /api/reviews, poll until completion, verify report contains findings, requirement checks, test assessment, and verdict.

### Tests for User Story 1 ⚠️

- [X] T021 [P] [US1] Unit tests for PR URL parser (valid URLs, invalid URLs, non-GitHub URLs, edge cases) in ai-pr-reviewer/backend/tests/unit/url-parser.test.ts
- [X] T022 [P] [US1] Unit tests for diff parser (single file, multiple files, renamed files, deleted files, pagination) in ai-pr-reviewer/backend/tests/unit/diff-parser.test.ts
- [X] T023 [P] [US1] Unit tests for GitHub client (mock API responses, rate limit handling, retry on 429) in ai-pr-reviewer/backend/tests/unit/github-client.test.ts
- [X] T024 [P] [US1] Unit tests for AI pipeline stages (mock OpenAI responses, schema validation, error handling) in ai-pr-reviewer/backend/tests/unit/pipeline.test.ts
- [X] T025 [P] [US1] Unit tests for verdict logic (all pass → READY, critical found → NEEDS CHANGES, stage failed → INCOMPLETE) in ai-pr-reviewer/backend/tests/unit/verdict.test.ts
- [X] T026 [P] [US1] Integration test for full review flow (mock GitHub + OpenAI, verify end-to-end) in ai-pr-reviewer/backend/tests/integration/review-flow.test.ts

### Implementation for User Story 1

- [X] T027 [US1] Implement PR URL parser (extract owner, repo, pr_number; validate format) in ai-pr-reviewer/backend/src/modules/pull-requests/url-parser.ts
- [X] T028 [US1] Implement GitHub client wrapper with Octokit (auth, retry, rate limit handling) in ai-pr-reviewer/backend/src/modules/github/github-client.ts
- [X] T029 [US1] Implement PR fetcher (metadata, description, commits, base/head branch) in ai-pr-reviewer/backend/src/modules/github/pr-fetcher.ts
- [X] T030 [US1] Implement diff parser with pagination support for large PRs in ai-pr-reviewer/backend/src/modules/github/diff-parser.ts
- [X] T031 [US1] Define GitHub API type definitions in ai-pr-reviewer/backend/src/modules/github/types.ts
- [X] T032 [US1] Implement PR analyzer orchestrator (coordinates fetcher + diff parser) in ai-pr-reviewer/backend/src/modules/pull-requests/pr-analyzer.ts
- [X] T033 [US1] Define pull-request module types in ai-pr-reviewer/backend/src/modules/pull-requests/types.ts
- [X] T034 [US1] Implement OpenAI client wrapper with structured outputs and retry in ai-pr-reviewer/backend/src/modules/ai-review/openai-client.ts
- [X] T035 [US1] Implement token usage tracker in ai-pr-reviewer/backend/src/modules/ai-review/token-tracker.ts
- [X] T036 [US1] Define AI review types (Finding, StageResult, PipelineConfig) with Zod schemas in ai-pr-reviewer/backend/src/modules/ai-review/types.ts
- [X] T037 [US1] Implement requirement analysis stage prompt in ai-pr-reviewer/backend/src/prompts/requirement-analysis.ts
- [X] T038 [US1] Implement changed file analysis stage prompt in ai-pr-reviewer/backend/src/prompts/changed-file-analysis.ts
- [X] T039 [US1] Implement breaking change analysis stage prompt in ai-pr-reviewer/backend/src/prompts/breaking-change.ts
- [X] T040 [US1] Implement bug detection stage prompt in ai-pr-reviewer/backend/src/prompts/bug-detection.ts
- [X] T041 [US1] Implement security analysis stage prompt in ai-pr-reviewer/backend/src/prompts/security-analysis.ts
- [X] T042 [US1] Implement test coverage analysis stage prompt in ai-pr-reviewer/backend/src/prompts/test-coverage.ts
- [X] T043 [US1] Implement deduplication stage prompt in ai-pr-reviewer/backend/src/prompts/deduplication.ts
- [X] T044 [US1] Implement requirement analysis stage in ai-pr-reviewer/backend/src/modules/ai-review/stages/requirement-analysis.ts
- [X] T045 [US1] Implement changed file analysis stage in ai-pr-reviewer/backend/src/modules/ai-review/stages/changed-file-analysis.ts
- [X] T046 [US1] Implement dependency analysis stage in ai-pr-reviewer/backend/src/modules/ai-review/stages/dependency-analysis.ts
- [X] T047 [US1] Implement breaking change analysis stage in ai-pr-reviewer/backend/src/modules/ai-review/stages/breaking-change-analysis.ts
- [X] T048 [US1] Implement bug detection stage in ai-pr-reviewer/backend/src/modules/ai-review/stages/bug-detection.ts
- [X] T049 [US1] Implement security analysis stage in ai-pr-reviewer/backend/src/modules/ai-review/stages/security-analysis.ts
- [X] T050 [US1] Implement test coverage analysis stage in ai-pr-reviewer/backend/src/modules/ai-review/stages/test-coverage-analysis.ts
- [X] T051 [US1] Implement final deduplication stage in ai-pr-reviewer/backend/src/modules/ai-review/stages/final-deduplication.ts
- [X] T052 [US1] Implement multi-stage pipeline orchestrator in ai-pr-reviewer/backend/src/modules/ai-review/pipeline.ts
- [X] T053 [US1] Implement file context fetcher (get related source files from base branch) in ai-pr-reviewer/backend/src/modules/code-analysis/file-context.ts
- [X] T054 [US1] Implement caller tracer (find usages of changed functions) in ai-pr-reviewer/backend/src/modules/code-analysis/caller-tracer.ts
- [X] T055 [US1] Define code analysis types in ai-pr-reviewer/backend/src/modules/code-analysis/types.ts
- [X] T056 [US1] Implement breaking change detector in ai-pr-reviewer/backend/src/modules/impact-analysis/breaking-changes.ts
- [X] T057 [US1] Implement edge case identifier in ai-pr-reviewer/backend/src/modules/impact-analysis/edge-cases.ts
- [X] T058 [US1] Define impact analysis types in ai-pr-reviewer/backend/src/modules/impact-analysis/types.ts
- [X] T059 [US1] Implement report generator (assemble all stage results into final report) in ai-pr-reviewer/backend/src/modules/reports/report-generator.ts
- [X] T060 [US1] Implement verdict determination logic in ai-pr-reviewer/backend/src/modules/reports/verdict.ts
- [X] T061 [US1] Define report types in ai-pr-reviewer/backend/src/modules/reports/types.ts
- [X] T062 [US1] Implement review service (high-level orchestration: parse URL → fetch PR → run pipeline → save results) in ai-pr-reviewer/backend/src/services/review-service.ts
- [X] T063 [US1] Implement session service (CRUD for review sessions) in ai-pr-reviewer/backend/src/services/session-service.ts
- [X] T064 [US1] Implement finding service (query and manage findings) in ai-pr-reviewer/backend/src/services/finding-service.ts
- [X] T065 [US1] Implement reviews API routes (POST /reviews, GET /reviews/:id, GET /reviews) in ai-pr-reviewer/backend/src/routes/reviews.ts
- [X] T066 [US1] Implement findings API route (GET /reviews/:id/findings with filters) in ai-pr-reviewer/backend/src/routes/findings.ts

**Checkpoint**: Full review pipeline works end-to-end via API. Submit a PR URL, get a complete report with findings, requirements, test assessment, and verdict.

---

## Phase 4: User Story 2 - View Detailed Findings and Navigate to Source (Priority: P2)

**Goal**: Build the dashboard UI where developers view findings grouped by severity, navigate to source files, and see requirement verification and test results.

**Independent Test**: Complete a review via API, then open the dashboard, view findings by severity, click a finding to verify it links to the correct GitHub file location.

### Tests for User Story 2 ⚠️

- [X] T067 [P] [US2] Component test for FindingsList (renders grouped by severity, shows counts) in ai-pr-reviewer/frontend/src/components/__tests__/FindingsList.test.tsx
- [X] T068 [P] [US2] Component test for FindingCard (displays all fields, links to GitHub, shows unverified badge) in ai-pr-reviewer/frontend/src/components/__tests__/FindingCard.test.tsx
- [X] T069 [P] [US2] Component test for RequirementTable (shows status colors, evidence text) in ai-pr-reviewer/frontend/src/components/__tests__/RequirementTable.test.tsx
- [X] T070 [P] [US2] Component test for VerdictBanner (correct color/text for each verdict type) in ai-pr-reviewer/frontend/src/components/__tests__/VerdictBanner.test.tsx

### Implementation for User Story 2

- [X] T071 [US2] Implement shared TypeScript types for frontend in ai-pr-reviewer/frontend/src/services/types.ts
- [X] T072 [US2] Implement Axios API client with interceptors in ai-pr-reviewer/frontend/src/services/api.ts
- [X] T073 [US2] Implement PrUrlInput component (URL input with validation feedback) in ai-pr-reviewer/frontend/src/components/PrUrlInput.tsx
- [X] T074 [US2] Implement ReviewProgress component (stage-by-stage progress indicator) in ai-pr-reviewer/frontend/src/components/ReviewProgress.tsx
- [X] T075 [US2] Implement FindingCard component (severity badge, file link, expandable details) in ai-pr-reviewer/frontend/src/components/FindingCard.tsx
- [X] T076 [US2] Implement FindingsList component (grouped by severity, filter controls) in ai-pr-reviewer/frontend/src/components/FindingsList.tsx
- [X] T077 [US2] Implement RequirementTable component (status table with evidence) in ai-pr-reviewer/frontend/src/components/RequirementTable.tsx
- [X] T078 [US2] Implement TestResults component (test summary + missing scenarios) in ai-pr-reviewer/frontend/src/components/TestResults.tsx
- [X] T079 [US2] Implement VerdictBanner component (color-coded merge recommendation) in ai-pr-reviewer/frontend/src/components/VerdictBanner.tsx
- [X] T080 [US2] Implement Dashboard page (URL input, start button, progress, results) in ai-pr-reviewer/frontend/src/pages/Dashboard.tsx
- [X] T081 [US2] Implement ReviewDetail page (full report view with all sections) in ai-pr-reviewer/frontend/src/pages/ReviewDetail.tsx
- [X] T082 [US2] Implement App component with routing in ai-pr-reviewer/frontend/src/App.tsx
- [X] T083 [US2] Implement main entry point in ai-pr-reviewer/frontend/src/main.tsx
- [X] T084 [US2] Configure Vite with proxy to backend in ai-pr-reviewer/frontend/vite.config.ts

**Checkpoint**: Dashboard displays a completed review with all sections navigable. Findings link to GitHub source.

---

## Phase 5: User Story 3 - Review History and Comparison (Priority: P3)

**Goal**: Display history of all previous reviews with ability to open any past review.

**Independent Test**: Run two reviews, verify both appear in history list with correct metadata, click one to load its full report.

### Tests for User Story 3 ⚠️

- [X] T085 [P] [US3] Component test for ReviewHistory (lists sessions, shows verdict badges, pagination) in ai-pr-reviewer/frontend/src/components/__tests__/ReviewHistory.test.tsx

### Implementation for User Story 3

- [X] T086 [US3] Implement ReviewHistory component (list with filters, pagination) in ai-pr-reviewer/frontend/src/components/ReviewHistory.tsx
- [X] T087 [US3] Implement History page in ai-pr-reviewer/frontend/src/pages/History.tsx
- [X] T088 [US3] Add history navigation to App routing in ai-pr-reviewer/frontend/src/App.tsx

**Checkpoint**: History page lists all reviews; clicking one loads the full detail view.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [X] T089 [P] Write architecture documentation in docs/architecture.md
- [X] T090 [P] Create README.md with setup instructions, API reference, and usage guide in ai-pr-reviewer/README.md
- [X] T091 [P] Add Dockerfile for backend in ai-pr-reviewer/Dockerfile.backend
- [X] T092 [P] Add Dockerfile for frontend in ai-pr-reviewer/Dockerfile.frontend
- [X] T093 Implement input sanitization utility in ai-pr-reviewer/backend/src/utils/sanitize.ts
- [X] T094 Add rate limiting middleware for API endpoints in ai-pr-reviewer/backend/src/middleware/rate-limiter.ts
- [X] T095 Run full test suite and fix any failures
- [X] T096 Validate quickstart.md scenarios end-to-end
- [X] T097 Performance optimization: verify batch processing handles 100+ file PRs within time limits

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion — BLOCKS all user stories
- **User Story 1 (Phase 3)**: Depends on Foundational — core MVP
- **User Story 2 (Phase 4)**: Depends on Foundational + US1 API endpoints
- **User Story 3 (Phase 5)**: Depends on US2 (uses same API, adds history view)
- **Polish (Phase 6)**: Depends on all desired user stories being complete

### User Story Dependencies

- **US1 (P1)**: Can start after Foundational — no dependencies on other stories
- **US2 (P2)**: Can start after US1 API is available (needs real data to display)
- **US3 (P3)**: Can start after US2 (reuses components and API patterns)

### Within Each User Story

- Tests MUST be written and FAIL before implementation
- Types/interfaces before services
- Services before routes/endpoints
- Core implementation before integration
- Story complete before moving to next priority

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel
- All Foundational tasks marked [P] can run in parallel (within Phase 2)
- All test tasks within a story marked [P] can run in parallel
- Prompt files (T037-T043) can all be created in parallel
- Stage implementations (T044-T051) can be created in parallel once types exist
- Frontend components (T073-T079) can be built in parallel once types exist

---

## Implementation Strategy

**MVP Scope**: Phase 1 + Phase 2 + Phase 3 (User Story 1) delivers a working
API-based PR reviewer. A developer can submit a PR URL and receive a complete
report via the API.

**Incremental Delivery**:
1. After Phase 3: API is fully functional, testable via curl/Postman
2. After Phase 4: Visual dashboard for browsing results
3. After Phase 5: History and comparison capabilities
4. After Phase 6: Production-ready with docs, Docker, and optimizations
