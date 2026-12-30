import type { Status } from "./types";

/**
 * The messages of section 3.9 of the classeq2 book. Names, clades and counts
 * change from one query to the next, so a message is known by its beginning.
 * The order matters: the longer beginning comes first.
 */
const REASONS = [
  ["evidenceBelowThreshold", "Evidence below threshold"],
  ["moreDistantThanLeaves", "Query more distant than the clade's leaves"],
  ["noSpecificKmer", "No k-mer specific to a child of the root"],
  ["lcaAccepted", "LCA Accepted"],
  ["multipleProposals", "Multiple proposals"],
  ["noOverlap", "Query sequence has no overlapping kmers"],
  ["notRelated", "Query sequence "],
  ["lowCoverageUnderRootChild", "Insufficient kmers coverage under the root child"],
  ["lowCoverage", "Insufficient kmers coverage"],
  ["noDecisiveEvidence", "No decisive evidence among the root children"],
  ["rootTie", "Tie between root children"],
  ["noIntrospection", "Tree introspection not possible"],
] as const;

export type Reason = (typeof REASONS)[number][0] | "leafReached" | "unknown";

export const STATUSES: readonly Status[] = [
  "IdentityFound",
  "MaxResolutionReached",
  "Inconclusive",
  "Unclassifiable",
];

export function readCode(code: string): { status: Status | undefined; reason: Reason; message: string } {
  const at = code.indexOf(": ");
  const name = at === -1 ? code : code.slice(0, at);
  const message = at === -1 ? "" : code.slice(at + 2);
  const status = STATUSES.find((known) => known === name);

  if (status === "IdentityFound") return { status, reason: "leafReached", message };

  const reason = REASONS.find(([, beginning]) => message.startsWith(beginning))?.[0] ?? "unknown";
  return { status, reason, message };
}
