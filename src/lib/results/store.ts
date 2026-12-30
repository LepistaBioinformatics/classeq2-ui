import { NAMES, type Sort } from "../sort";
import { compare, parseFilter, type FilterToken, type TextKey } from "./filter";
import { readCode, STATUSES, type Reason } from "./reasons";
import { Tree, TreeError, type TreeView } from "./tree";
import { tsv } from "./tsv";
import type { Annotation, Leaf, Proposal, ResultRecord, Scores, Status } from "./types";

/** The name given to a record: that of its deepest annotated clade. */
export interface Taxon {
  /** `name:<SciName>`, `clade:<id>` for a clade without a name, or `refused`. */
  key: string;
  kind: "named" | "unnamed" | "refused";
  label: string;
  rank?: string;
  taxid?: number;
}

export interface Row {
  index: number;
  query: string;
  code: string;
  status?: Status;
  reason: Reason;
  message: string;
  taxon: Taxon;
  clade?: number;
  leaf?: Leaf;
  proposals?: Proposal[];
  annotations: Annotation[];
  scores?: Scores;
}

export interface Summary {
  total: number;
  matched: number;
  placed: number;
  refused: number;
  onLeaf: number;
  statuses: { status: Status; count: number }[];
  /** Why the refused records were refused, the most common first. */
  refusals: { reason: Reason; count: number }[];
}

export const COLUMNS = ["query", "taxon", "result", "clade", "coverage", "evidence"] as const;
export type Column = (typeof COLUMNS)[number];

export type GroupBy = "taxon" | "sample";

export interface Part {
  taxon: Taxon;
  count: number;
  onLeaf: number;
}

export interface Group {
  key: string;
  label: string;
  count: number;
  onLeaf: number;
  /** The taxon of the group, when grouped by taxon. */
  taxon?: Taxon;
  /** The taxa of the group, when grouped by sample, the most common first. */
  parts?: Part[];
}

/** A part of the groups: with whole names there may be as many as records. */
export interface GroupPage {
  total: number;
  groups: Group[];
  /** The group of the selection, wherever it is in the order. */
  open?: Group;
}

export interface Selection {
  filter: string;
  by?: GroupBy;
  separator?: string;
  /** Keeps the records of one group only. */
  group?: string;
}

export interface Suggestion {
  value: string;
  count: number;
}

export const REFUSED: Taxon = { key: "refused", kind: "refused", label: "refused" };

/** The part of the query name before the separator, or the whole name. */
export function sampleOf(query: string, separator: string | undefined): string {
  if (!separator) return query;
  const at = query.indexOf(separator);
  return at > 0 ? query.slice(0, at) : query;
}

/** As `named()` of the report.py of the database packages: the deepest clade with a name. */
export function taxonOf(record: Pick<ResultRecord, "placed" | "annotations" | "clade" | "proposals">): Taxon {
  if (!record.placed) return REFUSED;

  let deepest: Annotation | undefined;
  for (const annotation of record.annotations) {
    if (annotation.name !== undefined && (!deepest || annotation.clade > deepest.clade)) {
      deepest = annotation;
    }
  }

  if (!deepest) {
    const clade = record.clade ?? record.proposals?.map((proposal) => proposal.clade).join("/");
    return { key: `clade:${clade}`, kind: "unnamed", label: String(clade) };
  }

  // A species and the assemblies under it carry the same name: the rank and
  // the identifier are those of the outermost clade, as in report.tsv.
  let outermost = deepest;
  for (const annotation of record.annotations) {
    if (annotation.name === deepest.name && annotation.clade < outermost.clade) outermost = annotation;
  }

  return {
    key: `name:${deepest.name}`,
    kind: "named",
    label: deepest.name!,
    rank: outermost.rank,
    taxid: outermost.taxid,
  };
}

/** Distinct values, each known by a number. */
class Table<T> {
  readonly values: T[] = [];
  private readonly ids = new Map<unknown, number>();

  add(key: unknown, value: T): number {
    let id = this.ids.get(key);
    if (id === undefined) {
      id = this.values.length;
      this.values.push(value);
      this.ids.set(key, id);
    }
    return id;
  }
}

/** For each value, its place in the order of all of them. Equal values share a place. */
function places<T>(values: readonly T[], compareValues: (a: T, b: T) => number): Float64Array {
  const order = Uint32Array.from(values.keys()).sort((a, b) => compareValues(values[a], values[b]));
  const result = new Float64Array(values.length);
  let place = 0;
  order.forEach((index, at) => {
    if (at > 0 && compareValues(values[order[at - 1]], values[index]) !== 0) place += 1;
    result[index] = place;
  });
  return result;
}

/** Stands for the quoted name of the query in a message that repeats it. */
const QUERY_MARK = "\u0000";

/** A lineage is a list of annotations and the taxon it gives. */
interface Lineage {
  annotations: Annotation[];
  taxon: Taxon;
  text: string;
}

/** The records of a result, in columns, and the questions asked about them. */
export class ResultStore {
  private readonly queries: string[] = [];
  private readonly codeIds: number[] = [];
  private readonly lineageIds: number[] = [];
  private readonly cladeIds: number[] = [];
  private readonly coverage: number[] = [];
  private readonly evidence: number[] = [];
  private readonly rival: number[] = [];
  private readonly proposals = new Map<number, Proposal[]>();

  private readonly codes = new Table<{ code: string; status?: Status; reason: Reason }>();
  private readonly lineages = new Table<Lineage>();
  private readonly leaves = new Map<number, Leaf>();
  private readonly lineageKeys = new Map<Annotation[], Map<string, number>>();

  private reference?: { tree: Tree; names: Map<number, { name: string; rank?: string }> };
  private lastMatch?: { filter: string; indexes: Uint32Array };
  private lastGroups?: { key: string; groups: Group[] };
  private lastOrder?: { key: string; indexes: Uint32Array };
  private readonly ranks = new Map<Column, ArrayLike<number>>();

  get size(): number {
    return this.queries.length;
  }

  add(record: ResultRecord): void {
    const index = this.queries.length;
    this.lastMatch = undefined;
    this.lastGroups = undefined;
    this.lastOrder = undefined;
    this.ranks.clear();
    this.queries.push(record.query);

    const code = record.placed ? record.code : record.code.replace(`"${record.query}"`, QUERY_MARK);
    this.codeIds.push(this.codes.add(code, { code, ...readCode(code) }));

    this.lineageIds.push(this.lineageOf(record));
    this.cladeIds.push(record.clade ?? -1);
    this.coverage.push(record.scores?.coverage ?? NaN);
    this.evidence.push(record.scores?.evidence ?? NaN);
    this.rival.push(record.scores?.rival ?? NaN);

    if (record.leaf) this.leaves.set(record.leaf.id, record.leaf);
    if (record.proposals) this.proposals.set(index, record.proposals);
  }

  private lineageOf(record: ResultRecord): number {
    // The parser gives the same list for the same annotations, so the list
    // itself is the key; the taxon is part of it for clades without a name.
    const { annotations } = record;
    const named = annotations.some((annotation) => annotation.name !== undefined);
    const variant = record.placed && named ? "named" : taxonOf(record).key;

    let known = this.lineageKeys.get(annotations);
    if (!known) {
      known = new Map();
      if (annotations.length > 0) this.lineageKeys.set(annotations, known);
    }

    let id = known.get(variant);
    if (id === undefined) {
      const names = annotations.flatMap((annotation) => annotation.name ?? []);
      id = this.lineages.add(`${variant}\n${JSON.stringify(annotations)}`, {
        annotations,
        taxon: taxonOf(record),
        text: [...new Set(names)].join(" > ").toLowerCase(),
      });
      known.set(variant, id);
    }
    return id;
  }

  private isLeaf(index: number): boolean {
    return this.codes.values[this.codeIds[index]].status === "IdentityFound";
  }

  private taxonAt(index: number): Taxon {
    return this.lineages.values[this.lineageIds[index]].taxon;
  }

  /** The test of one token. What repeats in the columns is tested once. */
  private predicate(token: FilterToken): (index: number) => boolean {
    const onLineage = (test: (lineage: Lineage) => boolean) => {
      const passes = this.lineages.values.map(test);
      return (index: number) => passes[this.lineageIds[index]];
    };
    const onCode = (test: (code: { status?: Status; reason: Reason }) => boolean) => {
      const passes = this.codes.values.map(test);
      return (index: number) => passes[this.codeIds[index]];
    };

    switch (token.kind) {
      case "is":
        return onLineage(({ taxon }) => (taxon.kind === "refused") === (token.value === "refused"));
      case "cov":
        return (index) => compare(this.coverage[index], token.op, token.value);
      case "clade":
        return (index) => this.cladeIds[index] === token.value;
      case "ev":
        return (index) => compare(this.evidence[index], token.op, token.value);
      default: {
        const value = token.value.toLowerCase();
        const byName = (index: number) => this.queries[index].toLowerCase().includes(value);
        const byTaxon = onLineage(({ text }) => text.includes(value));

        if (token.kind === "q") return byName;
        if (token.kind === "t") return byTaxon;
        if (token.kind === "rank") return onLineage(({ taxon }) => taxon.rank?.toLowerCase() === value);
        if (token.kind === "status") return onCode(({ status }) => status?.toLowerCase() === value);
        if (token.kind === "reason") return onCode(({ reason }) => reason.toLowerCase() === value);
        return (index) => byName(index) || byTaxon(index);
      }
    }
  }

  /** Every token must match. An empty filter keeps every record. */
  private match(filter: string): Uint32Array {
    if (this.lastMatch?.filter === filter) return this.lastMatch.indexes;

    const tests = parseFilter(filter).map((token) => this.predicate(token));
    const indexes = new Uint32Array(this.size);
    let count = 0;

    for (let index = 0; index < this.size; index += 1) {
      if (tests.every((test) => test(index))) indexes[count++] = index;
    }

    this.lastMatch = { filter, indexes: indexes.slice(0, count) };
    return this.lastMatch.indexes;
  }

  private groupKey(index: number, by: GroupBy, separator: string | undefined): string {
    return by === "taxon" ? this.taxonAt(index).key : sampleOf(this.queries[index], separator);
  }

  private select({ filter, by, separator, group }: Selection): Uint32Array {
    const matched = this.match(filter);
    if (group === undefined || by === undefined) return matched;
    return matched.filter((index) => this.groupKey(index, by, separator) === group);
  }

  summary(filter: string): Summary {
    const matched = this.match(filter);
    const statuses = new Map<Status, number>();
    const refusals = new Map<Reason, number>();
    let refused = 0;

    for (const index of matched) {
      const { status, reason } = this.codes.values[this.codeIds[index]];
      if (status) statuses.set(status, (statuses.get(status) ?? 0) + 1);
      if (this.taxonAt(index).kind === "refused") {
        refused += 1;
        refusals.set(reason, (refusals.get(reason) ?? 0) + 1);
      }
    }

    return {
      total: this.size,
      matched: matched.length,
      placed: matched.length - refused,
      refused,
      onLeaf: statuses.get("IdentityFound") ?? 0,
      statuses: STATUSES.flatMap((status) => {
        const count = statuses.get(status);
        return count ? { status, count } : [];
      }),
      refusals: [...refusals].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    };
  }

  private allGroups({ filter, by = "taxon", separator }: Selection): Group[] {
    const key = JSON.stringify([filter, by, separator]);
    if (this.lastGroups?.key !== key) this.lastGroups = { key, groups: this.group(filter, by, separator) };
    return this.lastGroups.groups;
  }

  /** Groups in decreasing number of records; the refused ones come last. */
  groups(selection: Selection, start: number, end: number): GroupPage {
    const { group } = selection;
    const groups = this.allGroups(selection);

    return {
      total: groups.length,
      groups: groups.slice(start, end),
      open: group === undefined ? undefined : groups.find((item) => item.key === group),
    };
  }

  private group(filter: string, by: GroupBy, separator: string | undefined): Group[] {
    const groups = new Map<string, { group: Group; parts: Map<string, Part> }>();

    for (const index of this.match(filter)) {
      const key = this.groupKey(index, by, separator);
      const taxon = this.taxonAt(index);
      let entry = groups.get(key);

      if (!entry) {
        const label = by === "taxon" ? taxon.label : key;
        entry = {
          group: { key, label, count: 0, onLeaf: 0, taxon: by === "taxon" ? taxon : undefined },
          parts: new Map(),
        };
        groups.set(key, entry);
      }

      entry.group.count += 1;
      const onLeaf = Number(this.isLeaf(index));
      entry.group.onLeaf += onLeaf;

      if (by === "sample") {
        const part = entry.parts.get(taxon.key);
        if (part) {
          part.count += 1;
          part.onLeaf += onLeaf;
        } else entry.parts.set(taxon.key, { taxon, count: 1, onLeaf });
      }
    }

    const refusedLast = (a?: Taxon, b?: Taxon) => Number(a?.kind === "refused") - Number(b?.kind === "refused");

    return [...groups.values()]
      .map(({ group, parts }) =>
        by === "sample"
          ? {
              ...group,
              parts: [...parts.values()].sort((a, b) => refusedLast(a.taxon, b.taxon) || b.count - a.count),
            }
          : group,
      )
      .sort((a, b) => refusedLast(a.taxon, b.taxon) || b.count - a.count || NAMES.compare(a.label, b.label));
  }

  /** The place of each record in a column, as a number; NaN when it has no value there. */
  private rank(column: Column): ArrayLike<number> {
    let ranks = this.ranks.get(column);
    if (!ranks) {
      ranks = this.rankOf(column);
      this.ranks.set(column, ranks);
    }
    return ranks;
  }

  private rankOf(column: Column): ArrayLike<number> {
    switch (column) {
      case "coverage":
        return this.coverage;
      case "evidence":
        return this.evidence;
      case "clade":
        return Float64Array.from(this.cladeIds, (clade) => (clade === -1 ? NaN : clade));
      case "query":
        // The slow one: about 3 seconds for a million names.
        return places(this.queries, NAMES.compare);
      case "taxon": {
        const of = places(
          this.lineages.values.map(({ taxon }) => taxon.label),
          NAMES.compare,
        );
        const taxa = this.lineages.values.map(({ taxon }, id) => (taxon.kind === "refused" ? NaN : of[id]));
        return Float64Array.from(this.lineageIds, (id) => taxa[id]);
      }
      case "result": {
        // As drawn: the more resolved, the higher. The same status goes by its reason.
        const of = places(this.codes.values, (a, b) => {
          const level = ({ status }: { status?: Status }) => (status ? -STATUSES.indexOf(status) : -STATUSES.length);
          return level(a) - level(b) || NAMES.compare(a.reason, b.reason);
        });
        return Float64Array.from(this.codeIds, (id) => of[id]);
      }
    }
  }

  /** Records without a value come last in both directions; equal ones keep the order of the file. */
  private order(selection: Selection, sort: Sort<Column>): Uint32Array {
    const key = JSON.stringify([selection, sort]);
    if (this.lastOrder?.key !== key) {
      const ranks = this.rank(sort.column);
      const sign = sort.descending ? -1 : 1;
      const values = Float64Array.from(ranks, (rank) => (Number.isNaN(rank) ? Infinity : sign * rank));
      const indexes = this.select(selection)
        .slice()
        .sort((a, b) => values[a] - values[b] || a - b);
      this.lastOrder = { key, indexes };
    }
    return this.lastOrder.indexes;
  }

  rows(selection: Selection, start: number, end: number, sort?: Sort<Column>): { total: number; rows: Row[] } {
    const selected = sort ? this.order(selection, sort) : this.select(selection);
    return { total: selected.length, rows: Array.from(selected.subarray(start, end), (index) => this.row(index)) };
  }

  private row(index: number): Row {
    const query = this.queries[index];
    const { code, status, reason } = this.codes.values[this.codeIds[index]];
    const { annotations, taxon } = this.lineages.values[this.lineageIds[index]];
    const clade = this.cladeIds[index];
    // A function, so that `$` in a name is not read as a pattern.
    const written = code.replace(QUERY_MARK, () => `"${query}"`);

    return {
      index,
      query,
      code: written,
      status,
      reason,
      message: readCode(written).message,
      taxon,
      clade: clade === -1 ? undefined : clade,
      leaf: this.isLeaf(index) ? this.leaves.get(clade) : undefined,
      proposals: this.proposals.get(index),
      annotations,
      scores: Number.isNaN(this.evidence[index])
        ? undefined
        : { coverage: this.coverage[index], evidence: this.evidence[index], rival: this.rival[index] },
    };
  }

  /** The records of a selection, in its order, as a TSV file. */
  exportRecords(selection: Selection, sort?: Sort<Column>): Blob {
    const rows = function* (store: ResultStore) {
      for (const index of sort ? store.order(selection, sort) : store.select(selection)) {
        const { query, status, reason, message, taxon, clade, scores, leaf, annotations } = store.row(index);
        const names = new Set(annotations.flatMap(({ name }) => name ?? []));
        yield [
          query,
          status,
          reason,
          taxon.kind === "unnamed" ? undefined : taxon.label,
          taxon.rank,
          taxon.taxid,
          clade,
          leaf?.name,
          scores?.coverage,
          scores?.evidence,
          scores?.rival,
          [...names].join(" > "),
          message,
        ];
      }
    };
    return tsv(
      "query status reason name rank taxid clade sequence coverage evidence rival lineage message".split(" "),
      rows(this),
    );
  }

  /** The counts per taxon, or per sample and taxon, as a TSV file. The shares are of the whole or of the sample. */
  exportGroups(selection: Selection): Blob {
    const groups = this.allGroups(selection);
    const line = ({ taxon, count, onLeaf }: Part, total: number) => [
      taxon.kind === "unnamed" ? `unnamed clade ${taxon.label}` : taxon.label,
      taxon.rank,
      taxon.taxid,
      count,
      count / total,
      onLeaf,
    ];
    const head = ["name", "rank", "taxid", "reads", "share", "identity_found"];

    if (selection.by === "sample") {
      return tsv(
        ["sample", ...head],
        groups.flatMap(({ label, count, parts }) => parts!.map((part) => [label, ...line(part, count)])),
      );
    }
    const total = groups.reduce((sum, { count }) => sum + count, 0);
    return tsv(
      head,
      groups.map(({ taxon, count, onLeaf }) => line({ taxon: taxon!, count, onLeaf }, total)),
    );
  }

  /** Keeps the tree of the database, once the placements were found in it. */
  openTree(text: string): void {
    const tree = new Tree(text);
    const names = new Map<number, { name: string; rank?: string }>();
    for (const { annotations } of this.lineages.values) {
      for (const { clade, name, rank } of annotations) if (name !== undefined) names.set(clade, { name, rank });
    }

    for (let index = 0; index < this.size; index += 1) {
      const clade = this.cladeIds[index];
      const annotated = this.lineages.values[this.lineageIds[index]].annotations.map((annotation) => annotation.clade);
      const fits =
        clade === -1
          ? (this.proposals.get(index) ?? []).every((proposal) => tree.at.has(proposal.clade))
          : tree.holds(clade, annotated, this.isLeaf(index) ? (this.leaves.get(clade) ?? { id: clade }) : undefined);
      if (!fits) throw new TreeError("other-database");
    }
    this.reference = { tree, names };
  }

  /** The tree with the matching records; undefined before one was opened. */
  tree(filter: string, chosen: [clade: number, open: boolean][]): TreeView | undefined {
    if (!this.reference) return undefined;
    const counts = new Map<number, number>();
    let [placed, tied, refused] = [0, 0, 0];

    for (const index of this.match(filter)) {
      const clade = this.cladeIds[index];
      if (clade !== -1) {
        placed += 1;
        counts.set(clade, (counts.get(clade) ?? 0) + 1);
      } else if (this.taxonAt(index).kind === "refused") refused += 1;
      else tied += 1;
    }
    const { tree, names } = this.reference;
    return { ...tree.view(counts, names, new Map(chosen)), placed, tied, refused };
  }

  /** Values to offer after a key of the filter, among the records that match it now. */
  suggest(filter: string, key: TextKey, partial: string, max = 8): Suggestion[] {
    if (key === "q") return [];

    const counts = new Map<string, number>();
    const add = (value: string | undefined) => {
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
    };

    for (const index of this.match(filter)) {
      const code = this.codes.values[this.codeIds[index]];
      if (key === "status") add(code.status);
      else if (key === "reason") add(code.reason);
      else if (key === "rank") add(this.taxonAt(index).rank);
      else {
        const { annotations } = this.lineages.values[this.lineageIds[index]];
        new Set(annotations.map((annotation) => annotation.name)).forEach(add);
      }
    }

    return [...counts]
      .filter(([value]) => value.toLowerCase().includes(partial.toLowerCase()))
      .sort((a, b) => b[1] - a[1])
      .slice(0, max)
      .map(([value, count]) => ({ value, count }));
  }

  /** Separators found in most names that do group them, the fewest groups first. */
  separators(max = 4): string[] {
    const sample = this.queries.slice(0, 5000);
    const candidates = new Set(sample.join("").replace(/[\p{L}\p{N}\s]/gu, ""));

    return [...candidates]
      .map((separator) => ({
        separator,
        share: sample.filter((query) => query.includes(separator)).length / sample.length,
        groups: new Set(sample.map((query) => sampleOf(query, separator))).size,
      }))
      .filter(({ share, groups }) => share >= 0.5 && groups < sample.length)
      .sort((a, b) => b.share - a.share || a.groups - b.groups)
      .slice(0, max)
      .map(({ separator }) => separator);
  }
}
