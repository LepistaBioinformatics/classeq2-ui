import { describe, expect, it } from "vitest";
import { fixture, readRecords } from "../../../tests/fixtures/load";

const jsonl = fixture("xan-gyrb.jsonl");

describe("parseResults", () => {
  it("reads a leaf, whose clade is an object, and an internal clade, which is a number", async () => {
    const { records, report } = await readRecords(jsonl);
    expect(report).toEqual({ records: 1400, skipped: 0 });

    const leaf = records.find((record) => record.query === "reference|Xanthomonas_citri|6")!;
    expect(leaf.clade).toBe(96);
    expect(leaf.leaf).toEqual({ id: 96, parent: 94, name: "GCF_002759335.2" });
    expect(leaf.scores).toEqual({ coverage: 1, evidence: 70, rival: 0 });

    const internal = records.find((record) => record.query === "reference|Xanthomonas_citri|1")!;
    expect(internal.clade).toBe(94);
    expect(internal.leaf).toBeUndefined();
    expect(internal.annotations[1]).toEqual({
      clade: 82,
      name: "Xanthomonas citri",
      rank: "species",
      taxid: 346,
      tags: [],
    });
  });

  it("reads the same records from the YAML output", async () => {
    const [fromJson, fromYaml] = await Promise.all([jsonl, fixture("xan-gyrb.yaml")].map((text) => readRecords(text)));
    const byQuery = (records: typeof fromJson.records) => [...records].sort((a, b) => a.query.localeCompare(b.query));
    expect(byQuery(fromYaml.records)).toEqual(byQuery(fromJson.records));
  });

  it("reads the proposals of --no-evidence-rule", async () => {
    const { records } = await readRecords(fixture("no-evidence-rule.jsonl"));
    const tied = records.find((record) => record.code.startsWith("Inconclusive"))!;
    expect(tied.placed).toBe(true);
    expect(tied.clade).toBeUndefined();
    expect(tied.proposals!.length).toBeGreaterThan(1);
    expect(tied.scores).toBeUndefined();
  });

  it("keeps the good records of a file cut short and tells the line", async () => {
    const lines = jsonl.split("\n").slice(0, 3);
    const { records, report } = await readRecords(`${lines[0]}\n${lines[1]}\n${lines[2].slice(0, 80)}`);
    expect(records).toHaveLength(2);
    expect(report).toEqual({ records: 2, skipped: 1, firstSkippedLine: 3 });
  });

  it("keeps characters of several bytes that are cut between two pieces", async () => {
    const { records } = await readRecords(
      '{"query":"amostra ção 🌱","code":"IdentityFound","placement":{"clade":1}}\n',
      1,
    );
    expect(records[0].query).toBe("amostra ção 🌱");
  });

  it("reads YAML names that look like other values as text", async () => {
    const { records } = await readRecords(
      '---\r\nquery: "123"\r\ncode: IdentityFound\r\nplacement:\r\n  clade: 3\r\n---\r\nquery: "true"\r\ncode: "Unclassifiable: x"\r\n',
    );
    expect(records.map((record) => record.query)).toEqual(["123", "true"]);
    expect(records.map((record) => record.placed)).toEqual([true, false]);
  });

  it("reads the names of a sequencer from YAML", async () => {
    const names = ["A00123:45:HXXDSX:1:1101:7:1000", "A00123:45:HXXDSX:1:1101:7:1000 1:N:0:ACGT", "A::b"];
    const text = names.map((name) => `---\nquery: ${name}\ncode: IdentityFound\nplacement:\n  clade: 3\n`).join("");
    const { records } = await readRecords(text);
    expect(records.map((record) => record.query)).toEqual(names);
  });

  it("refuses an empty file and other kinds of file", async () => {
    await expect(readRecords(" \n\n")).rejects.toMatchObject({ reason: "empty" });
    await expect(readRecords(">seq\nACGT\n".repeat(100))).rejects.toMatchObject({ reason: "not-a-result" });
    await expect(readRecords('{"results":[]}')).rejects.toMatchObject({ reason: "not-a-result" });
    await expect(readRecords("database\tclade\n".repeat(3))).rejects.toMatchObject({ reason: "not-a-result" });
  });
});
