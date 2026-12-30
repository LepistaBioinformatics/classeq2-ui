import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fixturePath } from "../tests/fixtures/load";
import { Follower, readAnnotationsFile, readConfig } from "./detect";

let root: string;
const at = (...parts: string[]) => path.join(root, ...parts);

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "classeq-ui-"));
  cpSync(fixturePath("detect"), root, { recursive: true });
  touch("report.tsv", 100);
  touch("state.json", 101);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const touch = (name: string, seconds: number) => utimesSync(at("output", name), seconds, seconds);
const follow = async () => new Follower(await readConfig(at("detect.yaml")));

/** Replaces the state as the watcher does: written aside and renamed. */
function editState(edit: (state: any) => void, seconds: number) {
  const state = JSON.parse(readFileSync(at("output/state.json"), "utf8"));
  edit(state);
  writeFileSync(at("output/state.partial"), JSON.stringify(state));
  renameSync(at("output/state.partial"), at("output/state.json"));
  touch("state.json", seconds);
}

describe("readConfig", () => {
  it("resolves relative paths from the directory of the file, or from a given one", async () => {
    const config = await readConfig(at("detect.yaml"));
    expect(config).toMatchObject({
      output: at("output"),
      hasRelativePaths: true,
      intervalInSeconds: 10,
      threads: 1,
      matchCoverage: "community",
    });
    expect((await readConfig(at("detect.yaml"), "/elsewhere")).output).toBe("/elsewhere/output");
  });

  it("names the file and the field at fault", async () => {
    const write = (text: string) => writeFileSync(at("bad.yaml"), text);
    write("directory: a\npattern: '*'\ndatabases: []\n");
    await expect(readConfig(at("bad.yaml"))).rejects.toThrow(/bad\.yaml: the field "output" is missing/);
    write("directory: a\npattern: '*'\noutput: o\n");
    await expect(readConfig(at("bad.yaml"))).rejects.toThrow(/"databases"/);
    write("directory: a\npattern: '*'\noutput: o\ndatabases:\n- name: x\n  database: y\n  targets:\n  - name: z\n");
    await expect(readConfig(at("bad.yaml"))).rejects.toThrow(/databases\[0\]\.targets\[0\]: the field "minReads"/);
    write("just text");
    await expect(readConfig(at("bad.yaml"))).rejects.toThrow(/not a configuration/);
    await expect(readConfig(at("missing.yaml"))).rejects.toThrow(/missing\.yaml/);
  });
});

it("reads the YAML tags of an annotations file", () => {
  const items = readAnnotationsFile(readFileSync(at("annotations.yaml"), "utf8"));
  expect(items[0]).toEqual({ clade: 0, name: "Xanthomonas", rank: "genus", taxid: 338 });
});

describe("Follower", () => {
  it("gives the targets, files, notices and clades of the watcher", async () => {
    const follower = await follow();
    expect(await follower.poll()).toEqual({ changed: true, raised: [] });

    const { phase, targets, files, notices, clades } = follower.snapshot;
    expect(phase).toBe("following");
    expect(targets.map(({ label, reads, minReads, notice }) => [label, reads, minReads, Boolean(notice)])).toEqual([
      ["Xanthomonas citri", 184, 160, true],
      ["Xanthomonas oryzae", 199, 5000, false],
      ["Xanthomonas fragariae", 0, 10, false],
    ]);
    expect(files[0]).toMatchObject({ name: "sample.fasta", reads: 1400, placed: { "xan-gyrb": 1007 } });
    expect(notices).toHaveLength(1);
    expect(clades).toHaveLength(6);
    expect((await follower.poll()).changed).toBe(false);
  });

  it("keeps a notice whose minReads was changed afterwards", async () => {
    const text = readFileSync(at("detect.yaml"), "utf8");
    writeFileSync(at("detect.yaml"), text.replace("minReads: 160", "minReads: 900"));
    const follower = await follow();
    await follower.poll();
    expect(follower.snapshot.targets[0]).toMatchObject({ reads: 184, minReads: 900 });
    expect(follower.snapshot.targets[0].notice).toBeTruthy();
  });

  it("tells a new notice once", async () => {
    const follower = await follow();
    await follower.poll();
    editState(
      (state) => state.notices.push({ ...state.notices[0], target: "Xanthomonas oryzae", clades: [70], time: "later" }),
      200,
    );

    expect((await follower.poll()).raised.map(({ target }) => target)).toEqual(["Xanthomonas oryzae"]);
    editState((state) => state.files.push({ ...state.files[0], name: "b.fasta" }), 300);
    expect(await follower.poll()).toEqual({ changed: true, raised: [] });
  });

  it("waits for the first file, and tells the notice that comes with it", async () => {
    renameSync(at("output"), at("later"));
    const follower = await follow();
    await follower.poll();
    expect(follower.snapshot.phase).toBe("unreachable");
    expect(follower.snapshot.targets.map(({ reads }) => reads)).toEqual([0, 0, 0]);

    mkdirSync(at("output"));
    await follower.poll();
    expect(follower.snapshot.phase).toBe("waiting");

    rmSync(at("output"), { recursive: true });
    renameSync(at("later"), at("output"));
    expect((await follower.poll()).raised).toHaveLength(1);
    expect(follower.snapshot.phase).toBe("following");
  });

  it("keeps the last values when the directory goes away", async () => {
    const follower = await follow();
    await follower.poll();
    renameSync(at("output"), at("away"));
    expect((await follower.poll()).changed).toBe(true);
    expect(follower.snapshot).toMatchObject({ phase: "unreachable", files: [{ name: "sample.fasta" }] });

    renameSync(at("away"), at("output"));
    expect(await follower.poll()).toEqual({ changed: true, raised: [] });
    expect(follower.snapshot.phase).toBe("following");
  });

  it("leaves a save that is under way for later, but not for ever", async () => {
    const follower = await follow();
    touch("report.tsv", 500);
    expect((await follower.poll()).changed).toBe(false);
    await follower.poll();
    await follower.poll();
    expect((await follower.poll()).changed).toBe(true);
  });

  it("tells a state that cannot be read and keeps the last values", async () => {
    const follower = await follow();
    await follower.poll();
    writeFileSync(at("output/state.json"), "{");
    expect((await follower.poll()).changed).toBe(true);
    expect(follower.snapshot.problem).toBeTruthy();
    expect(follower.snapshot.files).toHaveLength(1);
  });

  it("counts the reads of the targets by file, up to the number of the watcher", async () => {
    const follower = await follow();
    await follower.poll();
    expect(await follower.readHistory()).toBe(true);
    for (const { reads, history } of follower.snapshot.targets) expect(history?.at(-1)?.reads).toBe(reads);
    expect(await follower.readHistory()).toBe(false);

    // One more file, of the same reads.
    editState((state) => {
      const [first] = state.files;
      state.files.push({ ...first, name: "again.fasta" });
      for (const clade of Object.values<any>(state.clades["xan-gyrb"])) clade.reads *= 2;
    }, 102);
    writeFileSync(
      at("output/report.tsv"),
      readFileSync(at("output/report.tsv"), "utf8")
        .split("\n")
        .map((line, index) => {
          const cells = line.split("\t");
          if (index > 0 && cells.length > 5) cells[5] = String(2 * Number(cells[5]));
          return cells.join("\t");
        })
        .join("\n"),
    );
    touch("report.tsv", 101);
    cpSync(at("output/placed/sample.fasta.xan-gyrb.jsonl"), at("output/placed/again.fasta.xan-gyrb.jsonl"));

    const before = follower.snapshot.targets.map(({ reads }) => reads!);
    await follower.poll();
    expect(follower.snapshot.targets[0].history).toHaveLength(1);
    expect(await follower.readHistory()).toBe(true);
    follower.snapshot.targets.forEach(({ history }, index) =>
      expect(history?.map(({ reads, added }) => [reads, added])).toEqual([
        [before[index], before[index]],
        [2 * before[index], before[index]],
      ]),
    );
  });

  it("gives no history when the placed reads do not add up", async () => {
    writeFileSync(at("output/placed/sample.fasta.xan-gyrb.jsonl"), "");
    const follower = await follow();
    await follower.poll();
    await follower.readHistory();
    const counted = follower.snapshot.targets.filter(({ reads }) => reads !== 0);
    expect(counted.length).toBeGreaterThan(0);
    expect(counted.every(({ history }) => history === undefined)).toBe(true);
  });

  it("opens only the records of a processed file", async () => {
    const follower = await follow();
    await follower.poll();
    expect(follower.placedPath("sample.fasta", "xan-gyrb")).toBe(at("output/placed/sample.fasta.xan-gyrb.jsonl"));
    expect(follower.placedPath("other.fasta", "xan-gyrb")).toBeUndefined();
    expect(follower.placedPath("sample.fasta", "other")).toBeUndefined();

    editState((state) => state.files.push({ ...state.files[0], name: "../../secret" }), 400);
    await follower.poll();
    expect(follower.placedPath("../../secret", "xan-gyrb")).toBeUndefined();
  });
});
