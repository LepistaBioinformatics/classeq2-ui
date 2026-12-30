import { parse as parseYaml } from "yaml";
import type { Annotation, Proposal, ResultRecord } from "./types";

export type ParseFailure = "empty" | "not-a-result";

export class ParseError extends Error {
  constructor(readonly reason: ParseFailure) {
    super(reason);
  }
}

export interface ParseReport {
  records: number;
  /** Records left out because they could not be read. */
  skipped: number;
  /** Line at which the first of them begins, counted from 1. */
  firstSkippedLine?: number;
}

interface Handlers {
  onRecord: (record: ResultRecord) => void;
  onProgress?: (bytes: number) => void;
}

/** With this many unreadable records and no good one, the file is another thing. */
const GIVE_UP_AFTER = 50;
const CACHE_LIMIT = 20_000;

type Plain = { [key: string]: unknown };

const isPlain = (value: unknown): value is Plain =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Values that repeat from record to record are kept once. */
class Interner<T> {
  private readonly known = new Map<string, T>();

  get(key: string, make: () => T): T {
    const found = this.known.get(key);
    if (found !== undefined) return found;
    if (this.known.size >= CACHE_LIMIT) this.known.clear();
    const value = make();
    this.known.set(key, value);
    return value;
  }
}

/** Reads the annotations of a result: each tag is a map of one entry. */
export function readAnnotations(value: unknown): Annotation[] {
  if (!Array.isArray(value)) return [];

  return value.filter(isPlain).map((item) => {
    const annotation: Annotation = { clade: Number(item.clade), tags: [] };

    for (const entry of Array.isArray(item.meta) ? item.meta : []) {
      if (!isPlain(entry)) continue;
      for (const [tag, content] of Object.entries(entry)) {
        if (tag === "SciName") annotation.name = String(content);
        else if (tag === "Rank") annotation.rank = String(content);
        else if (tag === "Taxid") annotation.taxid = Number(content);
        else annotation.tags.push({ tag, value: String(content) });
      }
    }

    return annotation;
  });
}

/** Turns the plain value of a record into a `ResultRecord`, or undefined. */
function toRecord(value: unknown, annotations: Interner<Annotation[]>): ResultRecord | undefined {
  if (!isPlain(value) || typeof value.query !== "string" || typeof value.code !== "string") {
    return undefined;
  }

  const record: ResultRecord = {
    query: value.query,
    code: value.code,
    placed: false,
    annotations: value.annotations
      ? annotations.get(JSON.stringify(value.annotations), () => readAnnotations(value.annotations))
      : [],
  };

  const { placement, scores } = value;

  if (isPlain(placement)) {
    record.placed = true;

    // An internal clade is a number, a leaf is an object.
    if (isPlain(placement.clade)) {
      const { id, parent, name } = placement.clade;
      if (typeof id !== "number") return undefined;
      record.clade = id;
      record.leaf = {
        id,
        parent: typeof parent === "number" ? parent : undefined,
        name: name === undefined || name === null ? undefined : String(name),
      };
    } else if (typeof placement.clade === "number") {
      record.clade = placement.clade;
    }

    if (Array.isArray(placement.proposals)) {
      record.proposals = placement.proposals.filter(isPlain).map((item): Proposal => ({
        clade: Number(isPlain(item.clade) ? item.clade.id : item.clade),
        one: Number(item.one),
        rest: Number(item.rest),
      }));
    }

    if (record.clade === undefined && !record.proposals) return undefined;
  }

  if (isPlain(scores)) {
    record.scores = {
      coverage: Number(scores.coverage),
      evidence: Number(scores.evidence),
      rival: Number(scores.rival),
    };
  }

  return record;
}

/** A name that YAML reads as it is written. A colon is plain text when neither a space nor the end follows. */
const PLAIN_QUERY = /^query: ([A-Za-z_](?:[\w|./=:-]*[\w|./=-])?)$/;
const YAML_WORDS = /^(true|false|null|yes|no|on|off|y|n)$/i;

/**
 * Reads one YAML document by its top-level blocks. The records of a file repeat
 * the same annotations and placements, so each block is parsed once.
 */
function readYamlDocument(lines: string[], blocks: Interner<unknown>): unknown {
  const value: Plain = {};
  let start = 0;

  while (start < lines.length) {
    let end = start + 1;
    while (end < lines.length && !/^[A-Za-z]/.test(lines[end])) end += 1;

    const plain = end === start + 1 ? PLAIN_QUERY.exec(lines[start]) : null;

    if (plain && !YAML_WORDS.test(plain[1])) {
      value.query = plain[1];
    } else {
      const text = lines.slice(start, end).join("\n");
      const parsed = text.startsWith("query:")
        ? parseYaml(text, { schema: "failsafe" })
        : blocks.get(text, () => parseYaml(text));
      if (!isPlain(parsed)) return undefined;
      Object.assign(value, parsed);
    }

    start = end;
  }

  return value;
}

/**
 * Reads the output of `cls place`, JSONL or YAML, told apart by the first
 * character. Records that cannot be read are counted and left out.
 */
export async function parseResults(
  stream: ReadableStream<Uint8Array>,
  { onRecord, onProgress }: Handlers,
): Promise<ParseReport> {
  const report: ParseReport = { records: 0, skipped: 0 };
  const annotations = new Interner<Annotation[]>();
  const blocks = new Interner<unknown>();

  let format: "jsonl" | "yaml" | undefined;
  let lineNumber = 0;
  let document: string[] = [];
  let documentLine = 1;

  const accept = (read: () => unknown, line: number) => {
    let record: ResultRecord | undefined;
    try {
      record = toRecord(read(), annotations);
    } catch {
      record = undefined;
    }

    if (record) {
      report.records += 1;
      onRecord(record);
      return;
    }

    report.skipped += 1;
    report.firstSkippedLine ??= line;
    if (report.records === 0 && report.skipped >= GIVE_UP_AFTER) {
      throw new ParseError("not-a-result");
    }
  };

  const closeDocument = () => {
    const lines = document;
    document = [];
    if (lines.length > 0) accept(() => readYamlDocument(lines, blocks), documentLine);
  };

  const takeLine = (raw: string) => {
    lineNumber += 1;
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;

    if (format === undefined) {
      if (line.trim() === "") return;
      format = line.trimStart().startsWith("{") ? "jsonl" : "yaml";
    }

    if (format === "jsonl") {
      if (line.trim() !== "") accept(() => JSON.parse(line), lineNumber);
      return;
    }

    if (/^(---|\.\.\.)\s*$/.test(line)) {
      closeDocument();
      return;
    }
    if (document.length === 0) {
      if (line.trim() === "" || line.startsWith("#")) return;
      documentLine = lineNumber;
    }
    document.push(line);
  };

  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let rest = "";

  try {
    for (;;) {
      const { done, value } = await reader.read();
      const text = done ? decoder.decode() : decoder.decode(value, { stream: true });

      let from = 0;
      let at = text.indexOf("\n");
      while (at !== -1) {
        takeLine(rest + text.slice(from, at));
        rest = "";
        from = at + 1;
        at = text.indexOf("\n", from);
      }
      rest += text.slice(from);

      if (done) break;
      bytes += value.byteLength;
      onProgress?.(bytes);
    }
  } finally {
    // Ends the download or the reading of the file when the parsing failed.
    void reader.cancel().catch(() => undefined);
  }

  if (rest !== "") takeLine(rest);
  closeDocument();

  if (format === undefined) throw new ParseError("empty");
  if (report.records === 0) throw new ParseError("not-a-result");
  return report;
}
