import type { ParseFailure, ParseReport } from "./parse";
import type { ResultStore } from "./store";

export type Source = { kind: "file"; file: File } | { kind: "url"; url: string };

export interface LoadedReport extends ParseReport {
  separators: string[];
}

export type LoadFailure = ParseFailure | "unreachable";

/** The questions of the page are the methods of the store with these names. */
export type Question = "summary" | "groups" | "rows" | "suggest";
export type Ask = <Q extends Question>(
  question: Q,
  ...args: Parameters<ResultStore[Q]>
) => Promise<ReturnType<ResultStore[Q]>>;

export type ToWorker =
  | { type: "load"; source: Source }
  | { type: "ask"; id: number; question: Question; args: unknown[] };

export type FromWorker =
  | { type: "progress"; bytes: number; total?: number }
  | { type: "loaded"; report: LoadedReport }
  | { type: "failed"; failure: LoadFailure }
  | { type: "answer"; id: number; value: unknown }
  | { type: "error"; id: number; message: string };
