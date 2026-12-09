# API Contract: AI PR Code Reviewer

**Base URL**: `/api`

## Endpoints

### POST /reviews

Start a new PR review.

**Request Body**:
```json
{
  "pr_url": "https://github.com/owner/repo/pull/123"
}
```

**Validation**:
- `pr_url`: Required, must match pattern `https://github.com/{owner}/{repo}/pull/{number}`

**Response 202 Accepted**:
```json
{
  "session_id": "uuid",
  "status": "pending",
  "message": "Review started"
}
```

**Error Responses**:
- `400`: Invalid PR URL format
- `404`: PR not found (requires valid GitHub token)
- `429`: Rate limit exceeded
- `500`: Internal server error

---

### GET /reviews/:sessionId

Get review status and summary.

**Response 200 OK**:
```json
{
  "session_id": "uuid",
  "status": "in_progress | completed | failed",
  "verdict": "ready_to_merge | needs_changes | review_incomplete | null",
  "pr_info": {
    "url": "https://github.com/owner/repo/pull/123",
    "title": "Add user authentication",
    "owner": "owner",
    "repo": "repo",
    "pr_number": 123,
    "base_branch": "develop",
    "head_branch": "feature/auth",
    "total_files_changed": 15
  },
  "summary": {
    "total_findings": 8,
    "critical": 1,
    "high": 3,
    "medium": 3,
    "low": 1,
    "missing_requirements": 2,
    "potential_breaking_changes": 1
  },
  "token_usage": {
    "input": 45000,
    "output": 12000
  },
  "created_at": "2026-12-09T10:00:00Z",
  "completed_at": "2026-12-09T10:04:32Z"
}
```

**Error Responses**:
- `404`: Session not found

---

### GET /reviews/:sessionId/findings

Get all findings for a review, optionally filtered.

**Query Parameters**:
- `severity`: Optional filter (critical, high, medium, low)
- `category`: Optional filter (breaking_change, bug, security, etc.)
- `file_path`: Optional filter by file
- `page`: Page number (default 1)
- `limit`: Results per page (default 50, max 100)

**Response 200 OK**:
```json
{
  "findings": [
    {
      "id": "uuid",
      "severity": "critical",
      "category": "breaking_change",
      "title": "Removed required parameter from public API",
      "file_path": "src/api/users.ts",
      "line_start": 42,
      "line_end": 45,
      "description": "The getUser function no longer accepts the 'includeProfile' parameter...",
      "why_it_matters": "All existing callers passing includeProfile will receive undefined...",
      "trigger_scenario": "Any client calling GET /users/:id?includeProfile=true will get a 500 error",
      "suggested_fix": "Add the parameter back as optional with a default value of false",
      "code_evidence": "export function getUser(id: string) { ... }",
      "verification_status": "confirmed",
      "stage": "breaking-change-analysis"
    }
  ],
  "total": 8,
  "page": 1,
  "limit": 50
}
```

---

### GET /reviews/:sessionId/requirements

Get requirement verification table.

**Response 200 OK**:
```json
{
  "requirements": [
    {
      "id": "uuid",
      "requirement_text": "Add JWT-based authentication for /api/users endpoints",
      "status": "implemented",
      "evidence": "JWT middleware added in src/middleware/auth.ts, applied to router in src/routes/users.ts:15",
      "file_path": "src/middleware/auth.ts",
      "notes": null
    }
  ]
}
```

---

### GET /reviews/:sessionId/test-assessment

Get test assessment for a review.

**Response 200 OK**:
```json
{
  "tests_reviewed": 12,
  "tests_executed": 0,
  "tests_passed": 0,
  "tests_failed": 0,
  "missing_scenarios": [
    {
      "description": "No test for empty email validation in register endpoint",
      "file_path": "src/routes/auth.ts"
    }
  ],
  "unexecuted_reasons": [
    {
      "test_name": "All tests",
      "reason": "Tests were not executed; CI results not available for this PR"
    }
  ],
  "summary": "12 existing tests identified but none were executed during this review."
}
```

---

### GET /reviews

List review history.

**Query Parameters**:
- `owner`: Filter by repository owner
- `repo`: Filter by repository name
- `status`: Filter by status
- `page`: Page number (default 1)
- `limit`: Results per page (default 20, max 100)

**Response 200 OK**:
```json
{
  "sessions": [
    {
      "session_id": "uuid",
      "pr_title": "Add user authentication",
      "owner": "acme",
      "repo": "webapp",
      "pr_number": 123,
      "status": "completed",
      "verdict": "needs_changes",
      "total_findings": 8,
      "critical_count": 1,
      "created_at": "2026-12-09T10:00:00Z"
    }
  ],
  "total": 42,
  "page": 1,
  "limit": 20
}
```

---

### GET /health

Health check endpoint.

**Response 200 OK**:
```json
{
  "status": "ok",
  "database": "connected",
  "timestamp": "2026-12-09T10:00:00Z"
}
```

## Error Format

All error responses use a consistent format:

```json
{
  "error": {
    "code": "INVALID_PR_URL",
    "message": "The provided URL does not match the expected GitHub PR URL format",
    "details": {
      "expected_pattern": "https://github.com/{owner}/{repo}/pull/{number}",
      "received": "https://gitlab.com/owner/repo/merge_requests/123"
    }
  }
}
```

**Error Codes**:
- `INVALID_PR_URL`: Malformed or non-GitHub PR URL
- `PR_NOT_FOUND`: PR does not exist or is inaccessible
- `AUTH_FAILED`: GitHub authentication failed
- `RATE_LIMITED`: GitHub or AI API rate limit hit
- `REVIEW_IN_PROGRESS`: A review for this PR is already running
- `INTERNAL_ERROR`: Unexpected server error
