import type { GithubClient } from './github-client.js';
import type { PrData } from './types.js';
import { logger } from '../../config/logger.js';

/**
 * Orchestrates fetching complete PR data (metadata, commits, files) from
 * GitHub. Pagination is handled inside {@link GithubClient}.
 */
export class PrFetcher {
    private readonly client: GithubClient;

    constructor(client: GithubClient) {
        this.client = client;
    }

    /**
     * Fetches full PR data for the given owner/repo/PR number.
     *
     * Metadata, commits, and files are fetched in parallel where possible to
     * minimise latency. The description falls back to the PR body when set.
     */
    async fetchPrData(owner: string, repo: string, prNumber: number): Promise<PrData> {
        logger.info('Fetching PR data', { owner, repo, prNumber });

        const [metadata, commits, files] = await Promise.all([
            this.client.getPr(owner, repo, prNumber),
            this.client.getPrCommits(owner, repo, prNumber),
            this.client.getPrFiles(owner, repo, prNumber),
        ]);

        const description = metadata.body?.trim() || `No description provided for ${metadata.title}`;

        logger.info(
            'PR data fetched',
            { owner, repo, prNumber, commitCount: commits.length, fileCount: files.length }
        );

        return {
            metadata,
            commits,
            files,
            description,
        };
    }
}
