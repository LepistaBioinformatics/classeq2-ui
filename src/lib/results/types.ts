export type Status = "IdentityFound" | "MaxResolutionReached" | "Inconclusive" | "Unclassifiable";

export interface Annotation {
  clade: number;
  name?: string;
  rank?: string;
  taxid?: number;
  /** The other tags (Gene, InferenceMethod, Note), as written. */
  tags: { tag: string; value: string }[];
}

export interface Leaf {
  id: number;
  parent?: number;
  name?: string;
}

export interface Proposal {
  clade: number;
  one: number;
  rest: number;
}

export interface Scores {
  coverage: number;
  evidence: number;
  rival: number;
}

/** One query of a `cls place` output. */
export interface ResultRecord {
  query: string;
  code: string;
  placed: boolean;
  /** The clade of the placement. An inconclusive placement has none. */
  clade?: number;
  leaf?: Leaf;
  proposals?: Proposal[];
  annotations: Annotation[];
  scores?: Scores;
}
