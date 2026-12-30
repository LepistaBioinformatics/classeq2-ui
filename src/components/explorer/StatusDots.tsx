import type { Status } from "@/lib/results/types";

/** How far down the tree the query was resolved, in dots of three. */
const FILLED: Record<Status, number> = {
  IdentityFound: 3,
  MaxResolutionReached: 2,
  Inconclusive: 1,
  Unclassifiable: 0,
};

/** Only a drawing: the text of the result goes with it. */
export function StatusDots({ status, className = "" }: { status?: Status; className?: string }) {
  if (!status) return null;
  return (
    <svg aria-hidden data-dots={FILLED[status]} viewBox="0 0 32 8" className={`inline-block h-2 w-8 ${className}`}>
      {[4, 16, 28].map((x, index) => (
        <circle
          key={x}
          cx={x}
          cy={4}
          r={3.25}
          stroke="currentColor"
          strokeWidth={1.25}
          fill={index < FILLED[status] ? "currentColor" : "none"}
          opacity={index < FILLED[status] ? 1 : 0.55}
        />
      ))}
    </svg>
  );
}
