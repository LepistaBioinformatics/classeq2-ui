import { readFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import { fixture, storeOf } from "../../../tests/fixtures/load";
import type { ResultStore } from "./store";

const text = readFileSync("public/examples/xan-gyrb.tree.json", "utf8");
let store: ResultStore;
beforeAll(async () => {
  store = await storeOf(fixture("xan-gyrb.jsonl"));
});

test("has no tree before one is opened, and tells a file that is not one", () => {
  expect(store.tree("", [])).toBeUndefined();
  expect(() => store.openTree("{")).toThrow("not-a-tree");
  expect(() => store.openTree('{"id":1}')).toThrow("not-a-tree");
  expect(() => store.openTree('{"id":0,"children":[{"id":0}]}')).toThrow("not-a-tree");
});

test("refuses the tree of another database, also with the same numbers", () => {
  expect(() => store.openTree(text.replace(/GCF_002759335/, "GCF_1"))).toThrow("other-database");
  const swapped = text.replace('"id":82,', '"id":-1,').replace('"id":83,', '"id":82,').replace('"id":-1,', '"id":83,');
  expect(swapped).not.toBe(text);
  expect(() => store.openTree(swapped)).toThrow("other-database");
  expect(() => store.openTree('{"id":0,"children":[{"id":1}]}')).toThrow("other-database");
});

test("puts every record at its clade, and closes what has none", () => {
  store.openTree(text);
  const view = store.tree("", [])!;
  expect(view).toMatchObject({ placed: 1007, tied: 0, refused: 393 });
  expect(view.nodes[0]).toMatchObject({ id: 0, parent: -1, under: 1007, leaves: 87, name: "Xanthomonas" });
  expect(view.nodes.reduce((sum, { own }) => sum + own, 0)).toBe(1007);
  expect(view.nodes.find(({ id }) => id === 82)).toMatchObject({ name: "Xanthomonas citri", under: 184 });

  for (const node of view.nodes.slice(1)) {
    const parent = view.nodes[node.parent];
    expect(parent.span![0] <= node.y && node.y <= parent.span![1]).toBe(true);
    if (!node.leaf) expect(node.span === undefined).toBe(node.under === 0);
  }
  const ends = view.nodes.filter(({ span }) => !span).map(({ y }) => y);
  expect(ends).toEqual([...Array(view.rows).keys()]);
});

test("follows the filter and the clades that the user turned", () => {
  store.openTree(text);
  const citri = store.tree('t:"xanthomonas citri"', [])!;
  expect(citri.placed).toBe(184);
  expect(citri.rows).toBeLessThan(store.tree("", [])!.rows);
  expect(store.tree("", [[0, false]])!.nodes).toHaveLength(1);

  const { nodes } = citri;
  const closed = nodes.find(({ leaf, span }) => !leaf && !span)!;
  expect(store.tree('t:"xanthomonas citri"', [[closed.id, true]])!.nodes.length).toBeGreaterThan(nodes.length);

  // A closed clade stays closed when the filter leaves it without records.
  const oryzae = store.tree('t:"xanthomonas oryzae"', [[82, false]])!;
  expect(oryzae.nodes.find(({ id }) => id === 82)?.span).toBeUndefined();

  const busiest = nodes.toSorted((a, b) => b.own - a.own)[0];
  expect(store.summary(`clade:${busiest.id}`).matched).toBe(busiest.own);
});
