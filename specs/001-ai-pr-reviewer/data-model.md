# Data Model: AI PR Code Reviewer

**Date**: 2026-12-09

## Entities

### ReviewSession

Represents a single PR review execution.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | Unique identifier |
| pr_url | VARCHAR(500) | NOT NULL, UNIQUE per repo+pr_number | The GitHub PR URL |
| owner | VARCHAR(100) | NOT NULL | GitHub repository owner |
| repo | VARCHAR(100) | NOT NULL | GitHub repository name |
| pr_number | INTEGER | NOT NULL | Pull request number |
| pr_title | VARCHAR(500) | NULL | PR title (fetched from GitHub) |
| base_branch | VARCHAR(200) | NULL | Target branch name |
| head_branch | VARCHAR(200) | NULL | Source branch name |
| status | ENUM | NOT NULL, DEFAULT 'pending' | pending, in_progress, completed, failed |
| verdict | ENUM | NULL | ready_to_merge, needs_changes, review_incomplete |
| total_files_changed | INTEGER | NULL | Count of changed files |
| total_findings | INTEGER | NULL, DEFAULT 0 | Total findings count |
| critical_count | INTEGER | NULL, DEFAULT 0 | Critical severity count |
| high_count | INTEGER | NULL, DEFAULT 0 | High severity count |
| medium_count | INTEGER | NULL, DEFAULT 0 | Medium severity count |
| low_count | INTEGER | NULL, DEFAULT 0 | Low severity count |
| token_usage_input | INTEGER | NULL, DEFAULT 0 | Total input tokens used |
| token_usage_output | INTEGER | NULL, DEFAULT 0 | Total output tokens used |
| error_message | TEXT | NULL | Error if status is failed |
| created_at | TIMESTAMP WITH TZ | NOT NULL, DEFAULT now() | When review was initiated |
| completed_at | TIMESTAMP WITH TZ | NULL | When review finished |

**Indexes**:
- `idx_sessions_owner_repo` on (owner, repo)
- `idx_sessions_status` on (status)
- `idx_sessions_created_at` on (created_at DESC)
- `uniq_sessions_pr` UNIQUE on (owner, repo, pr_number)

---

### Finding

A single issue identified during the review process.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | Unique identifier |
| session_id | UUID | FK → ReviewSession.id, NOT NULL, ON DELETE CASCADE | Parent review session |
| severity | ENUM | NOT NULL | critical, high, medium, low |
| category | VARCHAR(50) | NOT NULL | breaking_change, bug, security, performance, missing_requirement, edge_case, code_quality, test_coverage |
| title | VARCHAR(300) | NOT NULL | Short finding title |
| file_path | VARCHAR(500) | NOT NULL | Path to affected file in repo |
| line_start | INTEGER | NULL | Starting line number |
| line_end | INTEGER | NULL | Ending line number (for ranges) |
| description | TEXT | NOT NULL | What the problem is |
| why_it_matters | TEXT | NOT NULL | Why this is a problem |
| trigger_scenario | TEXT | NULL | Realistic scenario that could trigger it |
| suggested_fix | TEXT | NULL | Recommended solution |
| code_evidence | TEXT | NULL | Supporting code snippet |
| verification_status | ENUM | NOT NULL, DEFAULT 'confirmed' | confirmed, unverified |
| stage | VARCHAR(50) | NOT NULL | Which pipeline stage found this |
| created_at | TIMESTAMP WITH TZ | NOT NULL, DEFAULT now() | When finding was created |

**Indexes**:
- `idx_findings_session` on (session_id)
- `idx_findings_severity` on (severity)
- `idx_findings_category` on (category)
- `idx_findings_file` on (file_path)

---

### RequirementCheck

Maps a PR description requirement to its implementation status.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | Unique identifier |
| session_id | UUID | FK → ReviewSession.id, NOT NULL, ON DELETE CASCADE | Parent review session |
| requirement_text | TEXT | NOT NULL | The requirement as described in PR |
| status | ENUM | NOT NULL | implemented, partial, missing |
| evidence | TEXT | NULL | Code evidence supporting the status |
| file_path | VARCHAR(500) | NULL | Where the implementation lives |
| notes | TEXT | NULL | Additional context |

**Indexes**:
- `idx_reqchecks_session` on (session_id)
- `idx_reqchecks_status` on (status)

---

### TestAssessment

Summarizes test-related findings for a review.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | Unique identifier |
| session_id | UUID | FK → ReviewSession.id, NOT NULL, ON DELETE CASCADE, UNIQUE | Parent review session (1:1) |
| tests_reviewed | INTEGER | NOT NULL, DEFAULT 0 | Number of existing tests examined |
| tests_executed | INTEGER | NOT NULL, DEFAULT 0 | Number of tests actually run |
| tests_passed | INTEGER | NOT NULL, DEFAULT 0 | Tests that passed |
| tests_failed | INTEGER | NOT NULL, DEFAULT 0 | Tests that failed |
| missing_scenarios | JSONB | NOT NULL, DEFAULT '[]' | Array of {description, file_path} objects |
| unexecuted_reasons | JSONB | NULL | Array of {test_name, reason} objects |
| summary | TEXT | NULL | Overall test assessment narrative |

**Indexes**:
- `idx_testassess_session` on (session_id) UNIQUE

---

### FileChange

Tracks individual file modifications within a PR (transient, not persisted long-term).

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| path | VARCHAR(500) | NOT NULL | New file path |
| previous_path | VARCHAR(500) | NULL | Old path (for renames) |
| change_type | ENUM | NOT NULL | added, modified, deleted, renamed |
| additions | INTEGER | NOT NULL, DEFAULT 0 | Lines added |
| deletions | INTEGER | NOT NULL, DEFAULT 0 | Lines deleted |
| diff_content | TEXT | NULL | Unified diff content |
| patch_url | VARCHAR(500) | NULL | GitHub patch URL for this file |

*Note: FileChange data is held in memory during review processing and not
persisted to the database. It is reconstructed from the GitHub API as needed.*

## Relationships

```
ReviewSession 1───∞ Finding
ReviewSession 1───∞ RequirementCheck
ReviewSession 1───1 TestAssessment
```

## State Transitions

### ReviewSession.status

```
pending → in_progress → completed
pending → in_progress → failed
```

- `pending`: Review requested, not yet started
- `in_progress`: AI pipeline is running
- `completed`: All stages finished (verdict assigned)
- `failed`: Unrecoverable error occurred

### Finding.verification_status

- `confirmed`: Evidence directly supports the finding
- `unverified`: Suspicious pattern detected but cannot be fully confirmed
  from available code context
