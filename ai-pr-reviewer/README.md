# AI PR Code Reviewer

An AI-powered GitHub Pull Request Code Reviewer that automatically reviews PRs and identifies potential bugs, breaking changes, missing implementations, security vulnerabilities, performance issues, and unhandled edge cases.

## Features

- **PR Description Validation** — Verifies claimed features are actually implemented
- **Breaking Change Detection** — Identifies API contract changes, removed functions, schema changes
- **Bug & Edge Case Detection** — Finds null handling gaps, race conditions, async issues
- **Security Review** — Checks for injection, auth bypass, secrets exposure
- **Test Coverage Analysis** — Identifies missing test scenarios
- **Structured Reports** — Findings with severity, evidence, and actionable fixes
- **Merge Verdict** — READY TO MERGE / NEEDS CHANGES / REVIEW INCOMPLETE

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js 20, TypeScript, Express.js |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| Database | SQLite (better-sqlite3) |
| AI | OpenAI API (GPT-4o) |
| GitHub | Octokit (REST API) |
| Testing | Vitest, Supertest |

## Getting Started

### Prerequisites

- Node.js 20+
- GitHub Personal Access Token
- OpenAI API Key

No external database server is required — data is stored in a local SQLite file.

### 1. Configure Environment

```bash
cd backend
cp .env.example .env
```

Edit `.env` with your actual values:
```
DATABASE_PATH=./data/pr_reviewer.db
GITHUB_TOKEN=ghp_your_token
OPENAI_API_KEY=sk-your_key
PORT=3001
```

### 2. Install & Migrate

```bash
cd backend
npm install
npm run migrate
```

The migration creates the SQLite database file (at `DATABASE_PATH`) and applies
the schema. The `data/` directory is created automatically if needed.

### 3. Run Backend

```bash
cd backend
npm run dev
```

Backend: `http://localhost:3001`

### 4. Run Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend: `http://localhost:5173`

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/reviews` | Start a new PR review |
| GET | `/api/reviews/:id` | Get review status & summary |
| GET | `/api/reviews` | List review history |
| GET | `/api/reviews/:id/findings` | Get findings (filterable) |
| GET | `/api/reviews/:id/requirements` | Get requirement verification |
| GET | `/api/reviews/:id/test-assessment` | Get test assessment |
| GET | `/api/health` | Health check |

### Example: Start a Review

```bash
curl -X POST http://localhost:3001/api/reviews \
  -H "Content-Type: application/json" \
  -d '{"pr_url": "https://github.com/owner/repo/pull/123"}'
```

Response:
```json
{
  "session_id": "uuid-here",
  "status": "pending",
  "message": "Review started"
}
```

### Poll for Results

```bash
curl http://localhost:3001/api/reviews/{session_id}
```

## Project Structure

```
ai-pr-reviewer/
├── backend/
│   ├── src/
│   │   ├── config/          # Env, database, logger
│   │   ├── modules/
│   │   │   ├── github/      # GitHub API client, PR fetcher, diff parser
│   │   │   ├── pull-requests/  # URL parser, PR analyzer
│   │   │   ├── code-analysis/  # File context, caller tracing
│   │   │   ├── ai-review/   # Pipeline, stages, OpenAI client
│   │   │   ├── impact-analysis/ # Breaking changes, edge cases
│   │   │   └── reports/     # Report generator, verdict logic
│   │   ├── services/        # High-level orchestration
│   │   ├── prompts/         # AI prompt templates
│   │   ├── middleware/      # Error handler, validation, logging
│   │   ├── routes/          # Express route handlers
│   │   └── utils/           # Retry, batch, sanitize helpers
│   └── tests/               # Unit + integration tests
├── frontend/
│   └── src/
│       ├── components/      # React UI components
│       ├── pages/           # Dashboard, ReviewDetail, History
│       └── services/        # API client, types
├── docs/
├── docker-compose.yml
└── README.md
```

## Development

```bash
# Run backend tests
cd backend && npm test

# Run a single test file
npx vitest run tests/unit/url-parser.test.ts

# Type-check
cd backend && npx tsc --noEmit
cd frontend && npx tsc --noEmit

# Build for production
cd backend && npm run build
cd frontend && npm run build
```

## Important Rules

1. The reviewer is **evidence-based** — never fabricates findings
2. **Read-only** — never modifies the reviewed repository
3. **No auto-merge** — never merges PRs or posts comments
4. **Unverified items** are clearly marked, not reported as confirmed
5. **Accuracy over quantity** — fewer true findings > many false positives

## License

MIT
