import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, openSync } from "node:fs";
import { access, constants, mkdir, open, readdir, readFile, readlink, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { WatcherView } from "../src/lib/detect/types";
import { readConfig, type DetectConfig } from "./detect";

/** Finds, starts and stops `cls-watcher detect`. Processes are read from /proc: the application is made for Linux. */

const NAME = "cls-watcher";
/** Answers that the application writes in the language of the reader. */
export const MISSING = "missing";
export const ANOTHER = "another";
export const SILENT = "silent";
/** Earlier versions leave out the reads placed on a leaf. */
const FIRST_GOOD = [1, 0, 1];
/** The last line of a watcher that was asked to stop. */
const CLEAN_END = " INFO Watch ended";
const LOG_BYTES = 32 * 1024;
const LOG_LINES = 200;

/** A process, known also by the time of its start, since a number is used again. */
export interface ProcessId {
  pid: number;
  started: string;
}

/**
 * Electron leaves its files and sockets open to the programs it starts, and the
 * watcher may outlive it. The shell closes them and becomes the watcher.
 */
const CLEAN_START = `for fd in /proc/self/fd/*; do n=\${fd##*/}; [ "$n" -gt 2 ] && eval "exec $n>&-"; done; exec "$@"`;

const isProgram = (file: string) =>
  access(file, constants.X_OK).then(
    () => true,
    () => false,
  );

/** The program that the user chose, or the first of the PATH; a desktop session may not have that of cargo. */
export async function findProgram(chosen?: string): Promise<string | undefined> {
  const directories = [...(process.env.PATH ?? "").split(path.delimiter), path.join(homedir(), ".cargo", "bin")];
  const files = directories.filter(path.isAbsolute).map((directory) => path.join(directory, NAME));

  for (const file of chosen ? [chosen, ...files] : files) {
    if (await isProgram(file)) return file;
  }
  return undefined;
}

/** `cls 1.0.1` gives `1.0.1`; undefined when the program is another thing. */
export async function readVersion(program: string): Promise<string | undefined> {
  try {
    const { stdout } = await promisify(execFile)(program, ["--version"], { timeout: 5000 });
    return /^cls\S* (\d+\.\d+\.\d+\S*)/.exec(stdout)?.[1];
  } catch {
    return undefined;
  }
}

/** `cls` answers `--version` as `cls-watcher` does, and has no `detect`. */
export const isWatcher = (program: string) =>
  promisify(execFile)(program, ["detect", "--help"], { timeout: 5000 }).then(
    () => true,
    () => false,
  );

export function isOutdated(version: string): boolean {
  const parts = version.split(/[.-]/).map(Number);
  const at = FIRST_GOOD.findIndex((part, index) => part !== parts[index]);
  return at !== -1 && parts[at] < FIRST_GOOD[at];
}

/** The start of a process, in ticks since the start of the machine; undefined when it ended. */
async function startOf(pid: number): Promise<string | undefined> {
  try {
    const text = await readFile(`/proc/${pid}/stat`, "utf8");
    // The name, in brackets, may have spaces.
    const fields = text.slice(text.lastIndexOf(")") + 2).split(" ");
    return fields[0] === "Z" ? undefined : fields[19];
  } catch {
    return undefined;
  }
}

export const isAlive = async ({ pid, started }: ProcessId) => (await startOf(pid)) === started;

/** The configuration in the arguments of a `cls-watcher detect`, or undefined for another program. */
export function configOf(args: string[]): string | undefined {
  // A script has its interpreter first.
  const at = args.slice(0, 2).findIndex((arg) => path.basename(arg) === NAME);
  if (at === -1 || !args.includes("detect", at)) return undefined;

  for (const [index, arg] of args.entries()) {
    if (arg === "-c" || arg === "--config-file") return args[index + 1];
    if (arg.startsWith("--config-file=")) return arg.slice("--config-file=".length);
    if (/^-c./.test(arg)) return arg.slice(2).replace(/^=/, "");
  }
  return undefined;
}

const real = (file: string) => realpath(file).catch(() => path.resolve(file));

/** The watchers of this computer that write in the output directory of a configuration. */
export async function findRunning(output: string): Promise<ProcessId[]> {
  const pids = (await readdir("/proc")).filter((name) => /^\d+$/.test(name)).map(Number);
  const wanted = await real(output);

  const found = await Promise.all(
    pids.map(async (pid): Promise<ProcessId | undefined> => {
      try {
        const args = (await readFile(`/proc/${pid}/cmdline`, "utf8")).split("\0").slice(0, -1);
        const given = configOf(args);
        if (!given) return undefined;

        const cwd = await readlink(`/proc/${pid}/cwd`);
        const config = await readConfig(path.resolve(cwd, given), cwd);
        const started = await startOf(pid);
        return started && (await real(config.output)) === wanted ? { pid, started } : undefined;
      } catch {
        // It ended meanwhile, or belongs to another user.
        return undefined;
      }
    }),
  );
  return found.filter((item) => item !== undefined);
}

/** One line of the log of the watcher, short. A line that is not of the log, such as an error, stays as it is. */
export function readLogLine(line: string): string {
  try {
    const { timestamp, level, fields } = JSON.parse(line);
    const { message, ...rest } = fields;
    const values = Object.entries(rest)
      .filter(([key]) => !key.startsWith("log."))
      .map(([key, value]) => `${key}=${value}`);
    // Swedish writes the local time as 2026-12-30 14:39:45.
    return [new Date(timestamp).toLocaleString("sv-SE"), level, message, ...values].join(" ");
  } catch {
    return line;
  }
}

async function readLog(file: string): Promise<string[]> {
  const handle = await open(file).catch(() => undefined);
  if (!handle) return [];
  try {
    const { size } = await handle.stat();
    const start = Math.max(0, size - LOG_BYTES);
    const buffer = Buffer.alloc(size - start);
    await handle.read(buffer, 0, buffer.length, start);
    const lines = buffer.toString("utf8").split("\n");
    // The first line of a part is cut.
    if (start > 0) lines.shift();
    return lines
      .filter((line) => line.trim() !== "")
      .slice(-LOG_LINES)
      .map(readLogLine);
  } finally {
    await handle.close();
  }
}

/** What the watcher wrote when it could not go on. */
export function errorIn(log: string[]): string | undefined {
  const at = log.findLastIndex((line) => /^error: |panicked at/i.test(line));
  return at === -1 ? undefined : log.slice(at).join("\n");
}

/** A watcher started here, kept in the settings so that it is known after the window was closed. */
export interface Started extends ProcessId {
  output: string;
  log: string;
}

export class WatcherControl {
  private stopping = new Set<number>();
  private program?: { file: string; version?: string };

  constructor(
    private readonly logs: string,
    private started: Started[],
    private chosen: string | undefined,
    private readonly save: (started: Started[]) => Promise<void>,
  ) {}

  choose(file: string) {
    this.chosen = file;
    this.program = undefined;
  }

  private async findProgram() {
    if (this.program && (await isProgram(this.program.file))) return this.program;
    const file = await findProgram(this.chosen);
    this.program = file ? { file, version: await readVersion(file) } : undefined;
    return this.program;
  }

  /** The watchers started here that are still at work. */
  async own(): Promise<Started[]> {
    const alive = await Promise.all(this.started.map(isAlive));
    return this.started.filter((_, index) => alive[index]);
  }

  async look({ output }: DetectConfig): Promise<WatcherView> {
    const mine = this.started.findLast((item) => item.output === output);
    // By its process, not by its arguments: the configuration may be under edition.
    const alive = mine !== undefined && (await isAlive(mine));
    const [program, running] = await Promise.all([this.findProgram(), findRunning(output)]);
    const log = mine ? await readLog(mine.log) : [];
    const about = {
      program: program?.file,
      version: program?.version,
      outdated: program?.version !== undefined && isOutdated(program.version),
      log,
    };

    if (alive) return { ...about, state: this.stopping.has(mine.pid) ? "stopping" : "running", own: true, pid: mine.pid };
    if (running.length > 0) return { ...about, state: "running", own: false, pid: running[0].pid };

    // Told by the log, since the watcher may have ended while this application was closed.
    if (mine && !this.stopping.has(mine.pid) && !log.some((line) => line.includes(CLEAN_END))) {
      return { ...about, state: "failed", own: false, error: errorIn(log) ?? SILENT };
    }
    return { ...about, state: program ? "stopped" : "missing", own: false };
  }

  /** Gives why it was not started, if it was not. */
  async start(config: DetectConfig): Promise<string | undefined> {
    const program = await this.findProgram();
    if (!program) return MISSING;
    const own = (await this.own()).some((item) => item.output === config.output);
    if (own || (await findRunning(config.output)).length > 0) return ANOTHER;

    await mkdir(this.logs, { recursive: true });
    const log = path.join(this.logs, `${createHash("sha256").update(config.output).digest("hex").slice(0, 16)}.jsonl`);
    // A file, not a pipe: the watcher goes on when this application ends.
    const to = openSync(log, "w");
    const child = spawn("bash", ["-c", CLEAN_START, "bash", program.file, "--log-format", "jsonl", "detect", "-c", config.path], {
      cwd: config.base,
      detached: true,
      stdio: ["ignore", to, to],
    });
    closeSync(to);

    const failure = await new Promise<string | undefined>((resolve) => {
      child.once("spawn", () => resolve(undefined));
      child.once("error", (error) => resolve(error.message));
    });
    if (failure !== undefined) return failure;

    const { output } = config;
    const pid = child.pid!;
    this.stopping.delete(pid);
    child.unref();

    // One that ended already has no start left to read, and is kept for its log: no process has this start.
    const started = (await startOf(pid)) ?? "ended";
    this.started = [...(await this.own()).filter((item) => item.output !== output), { pid, started, output, log }];
    await this.save(this.started);

    // Until the shell became the watcher, or ended.
    for (let tries = 0; tries < 40 && child.exitCode === null; tries += 1) {
      if ((await findRunning(output)).length > 0) break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return undefined;
  }

  /** As Ctrl-C does: the watcher ends the file that it is reading, and saves. */
  async stop({ output }: Pick<DetectConfig, "output">) {
    const mine = (await this.own()).find((item) => item.output === output);
    if (!mine) return;
    this.stopping.add(mine.pid);
    process.kill(mine.pid, "SIGINT");
  }

  /** The new configuration may have another output directory. Ends when the file being read ended. */
  async restart(before: DetectConfig, now: DetectConfig): Promise<string | undefined> {
    await this.stop(before);
    while ((await this.own()).some((item) => item.output === before.output)) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    return this.start(now);
  }
}
