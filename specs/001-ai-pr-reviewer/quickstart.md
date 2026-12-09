# Quickstart: AI PR Code Reviewer

**Date**: 2026-12-09

## Prerequisites

- Node.js 20+
- PostgreSQL 16 running locally or via Docker
- GitHub Personal Access Token (with `repo` scope for private repos, `public_repo` for public)
- OpenAI API Key

## Setup

### 1. Start PostgreSQL

```bash
docker run -d --name pr-reviewer-db \
  -e POSTGRES_USER=reviewer \
  -e POSTGRES_PASSWORD=reviewer_pass \
  -e POSTGRES_DB=pr_reviewer \
  -p 5432:5432 \
  postgres:16
```

### 2. Configure Environment

```bash
cd ai-pr-reviewer/backend
cp .env.example .env
```

Edit `.env`:
```
DATABASE_URL=postgresql://reviewer:reviewer_pass@localhost:5432/pr_reviewer
GITHUB_TOKEN=ghp_your_github_token_here
OPENAI_API_KEY=sk-your_openai_key_here
PORT=3001
```

### 3. Install Dependencies & Run Migrations

```bash
cd ai-pr-reviewer/backend
npm install
npm run migrate
```

### 4. Start Backend

```bash
cd ai-pr-reviewer/backend
npm run dev
```

Backend runs on `http://localhost:3001`.

### 5. Start Frontend

```bash
cd ai-pr-reviewer/frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:5173`.

## Validation Scenarios

### Scenario 1: Health Check

```bash
curl http://localhost:3001/api/health
```

**Expected**: `{"status":"ok","database":"connected",...}`

### Scenario 2: Invalid PR URL

```bash
curl -X POST http://localhost:3001/api/reviews \
  -H "Content-Type: application/json" \
  -d '{"pr_url": "https://gitlab.com/test/repo/merge_requests/1"}'
```

**Expected**: `400` with error code `INVALID_PR_URL`

### Scenario 3: Valid Public PR Review

```bash
curl -X POST http://localhost:3001/api/reviews \
  -H "Content-Type: application/json" \
  -d '{"pr_url": "https://github.com/facebook/react/pull/28000"}'
```

**Expected**: `202` with a `session_id`. Then poll:

```bash
curl http://localhost:3001/api/reviews/{session_id}
```

**Expected**: Status transitions from `pending` → `in_progress` → `completed` with a verdict.

### Scenario 4: View Findings

```bash
curl http://localhost:3001/api/reviews/{session_id}/findings?severity=critical
```

**Expected**: Array of critical findings with all required fields populated.

### Scenario 5: Requirement Verification

```bash
curl http://localhost:3001/api/reviews/{session_id}/requirements
```

**Expected**: Table of requirements with status (implemented/partial/missing) and evidence.

### Scenario 6: Dashboard Flow

1. Open `http://localhost:5173`
2. Paste a valid GitHub PR URL
3. Click "Start Review"
4. Watch progress indicator advance through stages
5. View completed report with findings grouped by severity
6. Click a finding to navigate to the GitHub file
7. Check review history for previous reviews

## Test Commands

```bash
# Run all backend tests
cd ai-pr-reviewer/backend
npm test

# Run specific test suite
npx vitest run tests/unit/url-parser.test.ts

# Run integration tests (requires PostgreSQL)
npx vitest run tests/integration/
```
