-- Initial schema for AI PR Code Reviewer (SQLite)

CREATE TABLE review_sessions (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || '8' || substr(lower(hex(randomblob(2))),2,3) || '-' || lower(hex(randomblob(6)))),
  pr_url VARCHAR(500) NOT NULL,
  owner VARCHAR(100) NOT NULL,
  repo VARCHAR(100) NOT NULL,
  pr_number INTEGER NOT NULL,
  pr_title VARCHAR(500),
  base_branch VARCHAR(200),
  head_branch VARCHAR(200),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'failed')),
  verdict VARCHAR(30) CHECK (verdict IN ('ready_to_merge', 'needs_changes', 'review_incomplete')),
  total_files_changed INTEGER,
  total_findings INTEGER DEFAULT 0,
  critical_count INTEGER DEFAULT 0,
  high_count INTEGER DEFAULT 0,
  medium_count INTEGER DEFAULT 0,
  low_count INTEGER DEFAULT 0,
  token_usage_input INTEGER DEFAULT 0,
  token_usage_output INTEGER DEFAULT 0,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  UNIQUE (owner, repo, pr_number)
);

CREATE INDEX idx_sessions_owner_repo ON review_sessions (owner, repo);
CREATE INDEX idx_sessions_status ON review_sessions (status);
CREATE INDEX idx_sessions_created_at ON review_sessions (created_at DESC);

CREATE TABLE findings (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || '8' || substr(lower(hex(randomblob(2))),2,3) || '-' || lower(hex(randomblob(6)))),
  session_id TEXT NOT NULL REFERENCES review_sessions(id) ON DELETE CASCADE,
  severity VARCHAR(10) NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  category VARCHAR(50) NOT NULL,
  title VARCHAR(300) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  line_start INTEGER,
  line_end INTEGER,
  description TEXT NOT NULL,
  why_it_matters TEXT NOT NULL,
  trigger_scenario TEXT,
  suggested_fix TEXT,
  code_evidence TEXT,
  verification_status VARCHAR(15) NOT NULL DEFAULT 'confirmed' CHECK (verification_status IN ('confirmed', 'unverified')),
  stage VARCHAR(50) NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_findings_session ON findings (session_id);
CREATE INDEX idx_findings_severity ON findings (severity);
CREATE INDEX idx_findings_category ON findings (category);
CREATE INDEX idx_findings_file ON findings (file_path);

CREATE TABLE requirement_checks (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || '8' || substr(lower(hex(randomblob(2))),2,3) || '-' || lower(hex(randomblob(6)))),
  session_id TEXT NOT NULL REFERENCES review_sessions(id) ON DELETE CASCADE,
  requirement_text TEXT NOT NULL,
  status VARCHAR(15) NOT NULL CHECK (status IN ('implemented', 'partial', 'missing')),
  evidence TEXT,
  file_path VARCHAR(500),
  notes TEXT
);

CREATE INDEX idx_reqchecks_session ON requirement_checks (session_id);
CREATE INDEX idx_reqchecks_status ON requirement_checks (status);

CREATE TABLE test_assessments (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || '8' || substr(lower(hex(randomblob(2))),2,3) || '-' || lower(hex(randomblob(6)))),
  session_id TEXT NOT NULL UNIQUE REFERENCES review_sessions(id) ON DELETE CASCADE,
  tests_reviewed INTEGER NOT NULL DEFAULT 0,
  tests_executed INTEGER NOT NULL DEFAULT 0,
  tests_passed INTEGER NOT NULL DEFAULT 0,
  tests_failed INTEGER NOT NULL DEFAULT 0,
  missing_scenarios TEXT NOT NULL DEFAULT '[]',
  unexecuted_reasons TEXT,
  summary TEXT
);

CREATE INDEX idx_testassess_session ON test_assessments (session_id);
