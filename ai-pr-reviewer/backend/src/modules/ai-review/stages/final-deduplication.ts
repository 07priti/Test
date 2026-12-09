import type { Finding, Severity } from '../types.js';

/**
 * Rank used to compare severities; higher is more severe.
 */
const SEVERITY_RANK: Record<Severity, number> = {
    critical: 4,
    high: 3,
    medium: 2,
    low: 1,
};

/**
 * Normalises a string for similarity comparison: lowercases, strips
 * punctuation and collapses whitespace.
 */
function normalize(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Computes a cheap token-overlap (Jaccard) similarity between two normalised
 * strings in the range [0, 1].
 */
function similarity(a: string, b: string): number {
    if (!a || !b) return 0;
    const tokensA = new Set(a.split(' '));
    const tokensB = new Set(b.split(' '));
    if (tokensA.size === 0 || tokensB.size === 0) return 0;

    let intersection = 0;
    for (const token of tokensA) {
        if (tokensB.has(token)) intersection += 1;
    }
    const union = tokensA.size + tokensB.size - intersection;
    return union === 0 ? 0 : intersection / union;
}

/** Threshold above which two findings on the same file are considered duplicates. */
const SIMILARITY_THRESHOLD = 0.5;

interface DedupGroup {
    key: string;
    representative: Finding;
    evidence: string[];
}

/**
 * De-duplicates a list of findings.
 *
 * Findings are grouped by `file_path` and then clustered when their
 * title/description are sufficiently similar. Within each cluster the finding
 * with the highest severity is kept as the representative; line ranges are
 * widened to cover all duplicates and code evidence from every duplicate is
 * merged onto the survivor.
 *
 * The returned array is stable: survivors keep their original relative order.
 */
export function deduplicateFindings(findings: Finding[]): Finding[] {
    if (findings.length <= 1) {
        return findings.map((f) => ({ ...f }));
    }

    // Group findings by file path, preserving first-seen order per file.
    const byFile = new Map<string, Finding[]>();
    for (const finding of findings) {
        const bucket = byFile.get(finding.file_path);
        if (bucket) {
            bucket.push(finding);
        } else {
            byFile.set(finding.file_path, [finding]);
        }
    }

    const result: Finding[] = [];

    for (const group of byFile.values()) {
        const clusters: DedupGroup[] = [];

        for (const candidate of group) {
            const candidateText = `${normalize(candidate.title)} ${normalize(candidate.description)}`;
            let matched: DedupGroup | undefined;

            for (const cluster of clusters) {
                const repText = `${normalize(cluster.representative.title)} ${normalize(
                    cluster.representative.description
                )}`;
                if (similarity(candidateText, repText) >= SIMILARITY_THRESHOLD) {
                    matched = cluster;
                    break;
                }
            }

            if (matched) {
                mergeInto(matched, candidate);
            } else {
                clusters.push({
                    key: candidate.file_path,
                    representative: { ...candidate },
                    evidence: candidate.code_evidence ? [candidate.code_evidence] : [],
                });
            }
        }

        for (const cluster of clusters) {
            result.push(finalizeCluster(cluster));
        }
    }

    return result;
}

/**
 * Folds `candidate` into an existing cluster, keeping the higher-severity
 * finding as the representative and widening the line range.
 */
function mergeInto(cluster: DedupGroup, candidate: Finding): void {
    const rep = cluster.representative;

    if (SEVERITY_RANK[candidate.severity] > SEVERITY_RANK[rep.severity]) {
        // Promote the candidate to representative but preserve the merged
        // line range computed so far.
        const mergedStart = minDefined(rep.line_start, candidate.line_start);
        const mergedEnd = maxDefined(rep.line_end, candidate.line_end);
        cluster.representative = { ...candidate };
        cluster.representative.line_start = mergedStart;
        cluster.representative.line_end = mergedEnd;
    } else {
        rep.line_start = minDefined(rep.line_start, candidate.line_start);
        rep.line_end = maxDefined(rep.line_end, candidate.line_end);
    }

    if (candidate.code_evidence && !cluster.evidence.includes(candidate.code_evidence)) {
        cluster.evidence.push(candidate.code_evidence);
    }
}

/**
 * Produces the final survivor finding for a cluster, attaching merged evidence.
 */
function finalizeCluster(cluster: DedupGroup): Finding {
    const survivor: Finding = { ...cluster.representative };
    if (cluster.evidence.length > 0) {
        survivor.code_evidence = cluster.evidence.join('\n---\n');
    }
    return survivor;
}

function minDefined(a?: number, b?: number): number | undefined {
    if (a === undefined) return b;
    if (b === undefined) return a;
    return Math.min(a, b);
}

function maxDefined(a?: number, b?: number): number | undefined {
    if (a === undefined) return b;
    if (b === undefined) return a;
    return Math.max(a, b);
}
