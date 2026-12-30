import { expect, test } from "vitest";
import { fixture, storeOf } from "../../../tests/fixtures/load";
import { tsv } from "./tsv";

const lines = async (file: Blob) => (await file.text()).replace(/\n$/, "").split("\n").map((line) => line.split("\t"));

test("writes the filtered records in their order", async () => {
  const store = await storeOf(fixture("xan-gyrb.jsonl"));
  const selection = { filter: "is:placed" };
  const sort = { column: "evidence", descending: true } as const;
  const [head, ...rows] = await lines(store.exportRecords(selection, sort));
  expect(rows).toHaveLength(1007);
  expect(rows.every((row) => row.length === head.length)).toBe(true);
  expect(rows.slice(0, 50).map(([query]) => query)).toEqual(store.rows(selection, 0, 50, sort).rows.map(({ query }) => query));

  const refused = await lines(store.exportRecords({ filter: "is:refused" }));
  expect(refused[1].slice(1, 4)).toEqual(["Unclassifiable", "notRelated", "refused"]);
});

test("writes the counts of the report of the benchmark", async () => {
  // Its lines are by source and organism: two parts of the name.
  const text = fixture("xan-gyrb.jsonl").replace(/"query":"([^|"]+)\|([^|"]+)\|/g, '"query":"$1+$2|');
  const store = await storeOf(text);
  const [, ...rows] = await lines(store.exportGroups({ filter: "", by: "sample", separator: "|" }));
  const [, ...expected] = fixture("xan-gyrb.expected.tsv").trimEnd().split("\n");
  const written = rows.map(([sample, name, , , reads]) => [...sample.split("+"), name, reads].join("\t"));
  expect(written.sort()).toEqual(expected.map((line) => line.split("\t").slice(0, 4).join("\t")).sort());
  expect(rows.reduce((sum, row) => sum + Number(row[6]), 0)).toBe(322);
});

test("gives shares that add up, and keeps a value in its cell", async () => {
  const store = await storeOf(fixture("xan-gyrb.jsonl"));
  const [head, ...rows] = await lines(store.exportGroups({ filter: "", by: "taxon" }));
  expect(head).toEqual(["name", "rank", "taxid", "reads", "share", "identity_found"]);
  expect(rows.reduce((sum, row) => sum + Number(row[4]), 0)).toBeCloseTo(1);
  expect(await tsv(["a", "b"], [["x\ty\nz", 1.5]]).text()).toBe("a\tb\nx y z\t1.5\n");
});
