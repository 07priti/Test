# AI PR Code Reviewer

An automated pull-request review tool that uses an 8-stage AI pipeline to analyze code changes and surface bugs, security issues, breaking changes, and test-coverage gaps.

## Overview

Given a GitHub pull-request URL, the service fetches the diff, runs it through a multi-stage OpenAI-powered analysis pipeline, and produces a structured review report with actionable findings.

## Architecture

| Layer     | Tech                                                        |
| --------- | ----------------------------------------------------------- |
| Backend   | Node.js 20, TypeScript (strict, ESM), Express 4             |
| Database  | SQLite via better-sqlite3 (WAL mode)                        |
| AI        | OpenAI (`gpt-4o`) through an 8-stage review pipeline        |
| GitHub    | @octokit/rest for PR fetching and diff parsing              |
| Frontend  | React 18, Vite, Tailwind CSS, React Router v6               |

## The 8-Stage Review Pipeline

1. Changed-file analysis
2. Bug detection
3. Security analysis
4. Breaking-change analysis
5. Dependency analysis
6. Requirement analysis
7. Test-coverage analysis
8. Final deduplication & report generation

## Getting Started

### Prerequisites

- Node.js 20 LTS
- A GitHub personal access token (with `repo` scope)
- An OpenAI API key

### Backend

```bash
cd ai-pr-reviewer/backend
cp .env.example .env   # then fill in GITHUB_TOKEN and OPENAI_API_KEY
npm install
npm run dev            # starts on http://localhost:3001
```

### Frontend

```bash
cd ai-pr-reviewer/frontend
npm install
npm run dev            # starts on http://localhost:5173 (proxies /api -> :3001)
```

### Tests

```bash
cd ai-pr-reviewer/backend
npm test               # vitest
```

## Configuration

All backend configuration is read from environment variables (see `ai-pr-reviewer/backend/.env.example`):

- `GITHUB_TOKEN` — GitHub PAT with `repo` scope
- `OPENAI_API_KEY` — OpenAI API key
- `OPENAI_MODEL` — model to use (default `gpt-4o`)
- `DATABASE_PATH` — SQLite file path
- `PORT` — HTTP port (default `3001`)

## Project Structure

```
ai-pr-reviewer/
├── backend/
│   └── src/
│       ├── config/          # env, database, logger
│       ├── db/              # migrations
│       ├── middleware/      # error handling, validation, logging
│       ├── modules/         # github, ai-review, reports, pull-requests
│       ├── services/        # session + review orchestration
│       └── server.ts
└── frontend/
    └── src/                 # React app (pages, components, services)
```

## Notes

- Secrets (`.env`), SQLite data files, logs, and `node_modules` are gitignored and never committed.
- Use `.env.example` as the template for local configuration.
