import type { PrData } from '../github/types.js';

/**
 * The result of analysing a PR: the raw PR data plus derived context used by
 * downstream AI review stages.
 */
export interface PrAnalysisResult {
    /** Full PR data (metadata, commits, files, description). */
    prData: PrData;
    /**
     * Map of file path -> full source content for related files fetched to
     * give the reviewer surrounding context.
     */
    fileContexts: Map<string, string>;
    /**
     * Simple caller map: function name -> list of file paths that reference
     * (potentially call) that function.
     */
    callerMap: Map<string, string[]>;
}

/**
 * A request to review a single pull request, identified by its URL.
 */
export interface ReviewRequest {
    prUrl: string;
}
