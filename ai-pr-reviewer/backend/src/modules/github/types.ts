/**
 * Type definitions for GitHub API data structures used by the PR reviewer.
 */

export interface PrUser {
    login: string;
    id: number;
    avatar_url?: string;
}

export interface PrMetadata {
    number: number;
    title: string;
    body: string | null;
    base_ref: string;
    head_ref: string;
    user: PrUser;
    state: 'open' | 'closed' | 'merged';
    html_url: string;
}

export type FileChangeType = 'added' | 'modified' | 'deleted' | 'renamed';

export interface FileChange {
    path: string;
    previous_path?: string;
    change_type: FileChangeType;
    additions: number;
    deletions: number;
    patch?: string;
    raw_url?: string;
}

export interface CommitAuthor {
    name: string;
    email: string;
}

export interface CommitInfo {
    sha: string;
    message: string;
    author: CommitAuthor;
    date: string;
}

export interface PrData {
    metadata: PrMetadata;
    commits: CommitInfo[];
    files: FileChange[];
    description: string;
}
