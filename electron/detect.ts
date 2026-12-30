import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { parse, type ScalarTag } from "yaml";
import type {
  CladeView,
  FileView,
  MonitorConfig,
  MonitorSnapshot,
  NoticeView,
  TargetView,
} from "../src/lib/detect/types";

/** Reads the configuration and the output directory of `cls-watcher detect`. It never writes. */

interface Target {
  name?: string;
  taxid?: number;
  clade?: number;
  rank?: string;
  minReads: number;
}

interface Database {
  name: string;
  database: string;
  annotations?: string;
  targets: Target[];
}

export interface DetectConfig extends MonitorConfig {
  databases: Database[];
}

type Plain = Record<string, unknown>;

const isPlain = (value: unknown): value is Plain =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export class ConfigError extends Error {}

function field<T>(from: Plain, name: string, type: "string" | "number", where: string): T {
  const value = from[name];
  if (value === undefined || value === null) throw new ConfigError(`${where}: the field "${name}" is missing`);
  if (typeof value !== type) throw new ConfigError(`${where}: the field "${name}" must be a ${type}`);
  return value as T;
}

function optional<T>(from: Plain, name: string, type: "string" | "number", where: string): T | undefined {
  return from[name] === undefined || from[name] === null ? undefined : field<T>(from, name, type, where);
}

function readTarget(value: unknown, where: string): Target {
  if (!isPlain(value)) throw new ConfigError(`${where}: must have fields`);

  const target: Target = {
    name: optional(value, "name", "string", where),
    taxid: optional(value, "taxid", "number", where),
    clade: optional(value, "clade", "number", where),
    rank: optional(value, "rank", "string", where),
    minReads: field(value, "minReads", "number", where),
  };

  if ([target.name, target.taxid, target.clade].filter((given) => given !== undefined).length !== 1) {
    throw new ConfigError(`${where}: a target takes one of name, taxid or clade`);
  }
  return target;
}

export async function readConfig(file: string, base = path.dirname(file)): Promise<DetectConfig> {
  let value: unknown;
  try {
    value = parse(await readFile(file, "utf8"));
  } catch (error) {
    throw new ConfigError(`${file}: ${(error as Error).message}`);
  }
  if (!isPlain(value)) throw new ConfigError(`${file}: this is not a configuration of cls-watcher detect`);

  let hasRelativePaths = false;
  const resolve = (given: string) => {
    if (!path.isAbsolute(given)) hasRelativePaths = true;
    return path.resolve(base, given);
  };

  const directory = resolve(field<string>(value, "directory", "string", file));
  const pattern = field<string>(value, "pattern", "string", file);
  const output = resolve(field<string>(value, "output", "string", file));

  if (!Array.isArray(value.databases) || value.databases.length === 0) {
    throw new ConfigError(`${file}: the field "databases" must list one database or more`);
  }

  const databases = value.databases.map((item: unknown, index): Database => {
    const where = `${file}: databases[${index}]`;
    if (!isPlain(item)) throw new ConfigError(`${where}: must have fields`);
    const annotations = optional<string>(item, "annotations", "string", where);
    const targets = item.targets ?? [];
    if (!Array.isArray(targets)) throw new ConfigError(`${where}: the field "targets" must be a list`);

    return {
      name: field(item, "name", "string", where),
      database: resolve(field<string>(item, "database", "string", where)),
      annotations: annotations && resolve(annotations),
      targets: targets.map((target, at) => readTarget(target, `${where}.targets[${at}]`)),
    };
  });

  return {
    path: file,
    base,
    hasRelativePaths,
    directory,
    pattern,
    output,
    intervalInSeconds: optional<number>(value, "intervalInSeconds", "number", file) ?? 10,
    threads: optional<number>(value, "threads", "number", file) ?? 1,
    matchCoverage: String(value.matchCoverage ?? "community"),
    databases,
  };
}

interface Tagged {
  clade: number;
  name?: string;
  rank?: string;
  taxid?: number;
}

const tag = (name: string): ScalarTag => ({
  tag: `!${name}`,
  resolve: (text) => ({ [name]: text }),
});
const TAGS = ["Taxid", "SciName", "Rank", "Gene", "InferenceMethod", "Note"].map(tag);

/** Reads an annotations file, in which each tag is a YAML tag (`!Taxid 338`). */
export function readAnnotationsFile(text: string): Tagged[] {
  const items: unknown = parse(text, { customTags: TAGS });
  if (!Array.isArray(items)) return [];

  return items.filter(isPlain).map((item) => {
    const tags: Plain = Object.assign({}, ...(Array.isArray(item.meta) ? item.meta.filter(isPlain) : []));
    return {
      clade: Number(item.clade),
      name: tags.SciName as string | undefined,
      rank: tags.Rank as string | undefined,
      taxid: tags.Taxid === undefined ? undefined : Number(tags.Taxid),
    };
  });
}

interface StateFile {
  files: (Omit<FileView, "placed"> & { placed?: Record<string, number> })[];
  clades: Record<string, Record<string, { reads: number }>>;
  notices: (NoticeView & { clades: number[] })[];
}

export function readReport(text: string): CladeView[] {
  return text
    .split("\n")
    .slice(1)
    .filter((line) => line !== "")
    .map((line) => {
      const [database, clade, name, rank, taxid, reads, files, firstFile, minReads] = line.split("\t");
      return {
        database,
        clade: Number(clade),
        name,
        rank,
        taxid,
        reads: Number(reads),
        files: Number(files),
        firstFile,
        target: minReads !== "",
      };
    });
}

/** The clades of a target, as the watcher finds them in the annotations. */
function matchClades(target: Target, annotations: Tagged[]): Tagged[] {
  if (target.clade !== undefined) {
    return [annotations.find(({ clade }) => clade === target.clade) ?? { clade: target.clade }];
  }
  if (target.taxid !== undefined) return annotations.filter(({ taxid }) => taxid === target.taxid);

  const same = (a: string | undefined, b: string) => a?.toLowerCase() === b.toLowerCase();
  return annotations.filter(
    ({ name, rank }) => same(name, target.name!) && (target.rank === undefined || same(rank, target.rank)),
  );
}

function viewTarget(
  target: Target,
  database: string,
  annotations: Tagged[],
  state: StateFile | undefined,
  report: CladeView[],
): TargetView {
  const matched = matchClades(target, annotations);
  const ids = new Set(matched.map(({ clade }) => clade));
  const label = matched[0]?.name ?? target.name ?? (target.taxid ? `taxid ${target.taxid}` : `clade ${target.clade}`);
  const view: TargetView = { database, label, rank: target.rank, minReads: target.minReads, reads: 0 };
  if (!state) return view;

  const counts = state.clades[database] ?? {};
  const sum = (clades: number[]) => clades.reduce((total, clade) => total + (counts[clade]?.reads ?? 0), 0);

  // As in the watcher, a notice is known by its clades: it stands when the user
  // changes `minReads` later.
  const notice = state.notices.find(
    (item) =>
      item.database === database &&
      item.clades.length > 0 &&
      (ids.size > 0 ? item.clades.every((clade) => ids.has(clade)) : item.target === label),
  );
  if (notice) return { ...view, label: notice.target, reads: sum(notice.clades), notice: notice.time };

  // The report leaves out a clade inside another of the same name, so its
  // lines can be added without counting a read twice.
  const lines = report.filter((line) => line.database === database && line.target && ids.has(line.clade));
  if (lines.length > 0) return { ...view, reads: lines.reduce((total, line) => total + line.reads, 0) };

  const found = [...ids].filter((clade) => counts[clade]);
  if (found.length > 1 || ids.size === 0) return { ...view, reads: undefined };
  return { ...view, reads: sum(found) };
}

const signature = async (file: string) => {
  try {
    const { mtimeMs, size, ino } = await stat(file);
    return { mtimeMs, text: `${mtimeMs}:${size}:${ino}` };
  } catch (error) {
    if (["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "")) return undefined;
    throw error;
  }
};

/** How many times a set of files that is being written is left for the next poll. */
const PATIENCE = 3;

/** Follows the output directory of one configuration. */
export class Follower {
  private seen?: string;
  private waits = 0;
  private annotations?: Map<string, Tagged[]>;
  private known: Set<string> | undefined;
  snapshot: MonitorSnapshot;

  constructor(readonly config: DetectConfig) {
    this.snapshot = {
      config: this.publicConfig(),
      phase: "waiting",
      targets: [],
      notices: [],
      files: [],
      clades: [],
    };
  }

  private publicConfig(): MonitorConfig {
    const { databases, ...rest } = this.config;
    return { ...rest, databases: databases.map(({ name, database }) => ({ name, database })) };
  }

  /**
   * Looks at the directory once. Gives whether the snapshot changed, and the
   * notices raised since the last look; those found at the first are not new.
   */
  async poll(): Promise<{ changed: boolean; raised: NoticeView[] }> {
    try {
      return await this.look();
    } catch (error) {
      const problem = (error as Error).message;
      const changed = this.snapshot.problem !== problem;
      this.snapshot = { ...this.snapshot, problem };
      return { changed, raised: [] };
    }
  }

  private async look(): Promise<{ changed: boolean; raised: NoticeView[] }> {
    const { output } = this.config;
    const statePath = path.join(output, "state.json");
    const reportPath = path.join(output, "report.tsv");
    const [directory, stateNow, reportNow] = await Promise.all([output, statePath, reportPath].map(signature));

    if (!stateNow) {
      const phase = directory ? "waiting" : "unreachable";
      const changed = this.seen !== phase;
      this.seen = phase;
      this.known ??= new Set();
      if (changed) {
        // An output that went away keeps its last values on screen.
        const empty = { notices: [], files: [], clades: [], targets: await this.targets(undefined, []) };
        const keep = phase === "unreachable" && this.snapshot.files.length > 0;
        this.snapshot = { ...this.snapshot, ...(keep ? {} : empty), phase, problem: undefined };
      }
      return { changed, raised: [] };
    }

    const seen = `${stateNow.text}|${reportNow?.text}`;
    if (seen === this.seen) return { changed: false, raised: [] };

    // The state is written last: a newer report means that a save is under way.
    if (reportNow && reportNow.mtimeMs > stateNow.mtimeMs && this.waits < PATIENCE) {
      this.waits += 1;
      return { changed: false, raised: [] };
    }

    const [stateText, reportText] = await Promise.all([
      readFile(statePath, "utf8"),
      reportNow ? readFile(reportPath, "utf8") : "",
    ]);
    const state = JSON.parse(stateText) as StateFile;
    const clades = readReport(reportText);

    this.snapshot = {
      config: this.snapshot.config,
      phase: "following",
      targets: await this.targets(state, clades),
      notices: state.notices,
      files: state.files.map((file) => ({ ...file, placed: file.placed ?? {} })),
      clades,
    };
    this.seen = seen;
    this.waits = 0;

    const keyOf = (notice: NoticeView) => `${notice.database}\n${notice.target}\n${notice.time}`;
    const before = this.known;
    this.known = new Set(state.notices.map(keyOf));
    return { changed: true, raised: before ? state.notices.filter((notice) => !before.has(keyOf(notice))) : [] };
  }

  private async targets(state: StateFile | undefined, report: CladeView[]): Promise<TargetView[]> {
    if (!this.annotations) {
      this.annotations = new Map();
      for (const { name, annotations } of this.config.databases) {
        if (!annotations) continue;
        // Without the file, targets by name stay without a number.
        const text = await readFile(annotations, "utf8").catch(() => "");
        this.annotations.set(name, text ? readAnnotationsFile(text) : []);
      }
    }

    return this.config.databases.flatMap(({ name, targets }) =>
      targets.map((target) => viewTarget(target, name, this.annotations!.get(name) ?? [], state, report)),
    );
  }

  /** The placed records of a processed file, or undefined when there are none to show. */
  placedPath(file: string, database: string): string | undefined {
    const record = this.snapshot.files.find(({ name }) => name === file);
    if (!record || record.error || !record.placed[database]) return undefined;
    if (!this.config.databases.some(({ name }) => name === database)) return undefined;

    const directory = path.join(this.config.output, "placed");
    const placed = path.join(directory, `${file}.${database}.jsonl`);
    return path.dirname(placed) === directory ? placed : undefined;
  }
}
