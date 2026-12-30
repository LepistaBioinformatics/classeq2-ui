import { spawn } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { readConfig } from "./detect";
import {
  configOf,
  errorIn,
  findProgram,
  findRunning,
  isOutdated,
  isWatcher,
  readLogLine,
  WatcherControl,
  type Started,
} from "./watcher";

let root: string;
const at = (...parts: string[]) => path.join(root, ...parts);

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "classeq-watcher-"));
  mkdirSync(at("bin"));
  cpSync("tests/fixtures/cls-watcher", at("bin/cls-watcher"));
  chmodSync(at("bin/cls-watcher"), 0o755);
  writeFileSync(at("detect.yaml"), "directory: in\npattern: '*'\noutput: out\ndatabases:\n  - name: a\n    database: a.cls\n");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("knows the configuration of a watcher from its arguments", () => {
  expect(configOf(["/x/cls-watcher", "detect", "-c", "a.yaml"])).toBe("a.yaml");
  expect(configOf(["cls-watcher", "-t", "4", "detect", "--config-file=a.yaml", "--once"])).toBe("a.yaml");
  expect(configOf(["/bin/sh", "/x/cls-watcher", "detect", "--config-file", "a b.yaml"])).toBe("a b.yaml");
  expect(configOf(["cls-watcher", "detect", "-ca.yaml"])).toBe("a.yaml");
  expect(configOf(["cls-watcher", "watch"])).toBeUndefined();
  expect(configOf(["vim", "x", "cls-watcher", "detect", "-c", "a.yaml"])).toBeUndefined();
});

test("tells the versions that lose reads", () => {
  expect(["0.16.0", "1.0.0", "1.0.1", "1.0.2", "1.1.0", "2.0.0"].filter(isOutdated)).toEqual(["0.16.0", "1.0.0"]);
});

test("shortens the log and keeps the error whole", () => {
  const line = '{"timestamp":"2026-12-30T17:14:39.8Z","level":"INFO","fields":{"message":"File processed","reads":280,"log.line":2}}';
  expect(readLogLine(line)).toMatch(/^2026-12-3\d \d\d:\d\d:39 INFO File processed reads=280$/);
  expect(errorIn(["x", "Error: database a", "Caused by:", "    No such file"])).toBe(
    "Error: database a\nCaused by:\n    No such file",
  );
  expect(errorIn(["error: unexpected argument"])).toBe("error: unexpected argument");
  expect(errorIn(["x"])).toBeUndefined();
});

test("prefers the program that was chosen", async () => {
  expect(await findProgram(at("bin/cls-watcher"))).toBe(at("bin/cls-watcher"));
});

test("starts one watcher for an output directory, finds it again and stops it", async () => {
  const config = await readConfig(at("detect.yaml"));
  let saved: Started[] = [];
  const control = (started: Started[]) =>
    new WatcherControl(at("logs"), started, at("bin/cls-watcher"), async (items) => void (saved = items));

  const first = control([]);
  expect(await first.look(config)).toMatchObject({ state: "stopped", version: "1.0.1", outdated: false });
  expect(await first.start(config)).toBeUndefined();
  expect(await first.look(config)).toMatchObject({ state: "running", own: true });
  expect(await first.start(config)).toMatch(/Another watcher/);

  // The application was closed and opened again.
  const later = control(saved);
  expect(await later.look(config)).toMatchObject({ state: "running", own: true });
  // The file is being edited: the watcher is still known, and is still one.
  const text = readFileSync(config.path, "utf8");
  writeFileSync(config.path, "directory: [");
  expect(await later.look(config)).toMatchObject({ state: "running", own: true });
  expect(await later.start(config)).toMatch(/Another watcher/);
  writeFileSync(config.path, text);
  // Nothing of this process stays open in the watcher.
  expect((await readdir(`/proc/${saved[0].pid}/fd`)).filter((fd) => Number(fd) > 2 && Number(fd) !== 10)).toEqual([]);
  await later.stop(config);
  await expect.poll(async () => (await later.look(config)).state, { timeout: 5000 }).toBe("stopped");
  expect(await later.own()).toEqual([]);
  // At another opening the log tells that it was asked to stop.
  expect((await control(saved).look(config)).state).toBe("stopped");

  await later.start(config);
  process.kill(saved[0].pid, "SIGKILL");
  const reopened = control(saved);
  await expect.poll(async () => (await reopened.look(config)).state, { timeout: 5000 }).toBe("failed");
  expect((await reopened.look(config)).error).toBe("It ended without a message.");
});

test("starts again after the first one ended", async () => {
  const config = await readConfig(at("detect.yaml"));
  let saved: Started[] = [];
  const control = new WatcherControl(at("logs"), [], at("bin/cls-watcher"), async (items) => void (saved = items));
  await control.start(config);
  const [first] = saved;
  expect(await control.restart(config, { ...config, output: at("other") })).toBeUndefined();
  expect(saved.map(({ output }) => output)).toEqual([at("other")]);
  expect(saved[0].pid).not.toBe(first.pid);
  expect(await control.own()).toHaveLength(1);
  await control.stop({ output: at("other") });
});

test("tells cls-watcher from other programs", async () => {
  expect(await isWatcher(at("bin/cls-watcher"))).toBe(true);
  expect(await isWatcher("/bin/false")).toBe(false);
});

test("does not stop a watcher started elsewhere, even by another file with the same output", async () => {
  cpSync(at("detect.yaml"), at("copy.yaml"));
  const child = spawn(at("bin/cls-watcher"), ["detect", "-c", "copy.yaml"], { cwd: root, stdio: "ignore" });
  try {
    await expect.poll(() => findRunning(at("out")), { timeout: 5000 }).toHaveLength(1);
    // The same number with another start is another process.
    const stale = { pid: child.pid!, started: "1", output: at("out"), log: at("none") };
    const control = new WatcherControl(at("logs"), [stale], at("bin/cls-watcher"), async () => {});
    const config = await readConfig(at("detect.yaml"));
    expect(await control.look(config)).toMatchObject({ state: "running", own: false });
    await control.stop(config);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(child.exitCode).toBeNull();
    expect(await findRunning(at("elsewhere"))).toEqual([]);
  } finally {
    child.kill("SIGKILL");
  }
});

test("tells why a watcher ended", async () => {
  writeFileSync(at("detect.yaml"), "directory: in\npattern: '*'\noutput: out\ndatabases:\n  - name: a\n    database: nope.cls\n");
  const config = await readConfig(at("detect.yaml"));
  const control = new WatcherControl(at("logs"), [], at("bin/cls-watcher"), async () => {});
  await control.start(config);
  await expect.poll(async () => (await control.look(config)).state, { timeout: 5000 }).toBe("failed");
  expect((await control.look(config)).error).toBe("Error: database a\nCaused by:\n    No such file or directory");
});
