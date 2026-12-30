import { beforeAll, describe, expect, it } from "vitest";
import { fixture, storeOf } from "../../../tests/fixtures/load";
import { parseFilter, serializeFilter } from "./filter";
import { readCode } from "./reasons";
import { ResultStore, type Column } from "./store";

let store: ResultStore;
beforeAll(async () => {
  store = await storeOf(fixture("xan-gyrb.jsonl"));
});

/** Rows of the expected report of the package: source, organism, name, reads, on_one_sequence. */
const expected = fixture("xan-gyrb.expected.tsv")
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => line.split("\t"));

describe("the counts of the explorer", () => {
  it("equal the expected report of the xan-gyrb package, by organism", () => {
    for (const [source, organism, name, reads] of expected) {
      const groups = store.groups({ filter: `q:"${source}|${organism}|"`, by: "taxon" }, 0, 100).groups;
      expect(groups.find((group) => group.label === name)?.count, `${organism} ${name}`).toBe(Number(reads));
    }
  });

  it("add up over the names", () => {
    const totals = new Map<string, number>();
    for (const [, , name, reads] of expected) totals.set(name, (totals.get(name) ?? 0) + Number(reads));
    const groups = store.groups({ filter: "", by: "taxon" }, 0, 100).groups;
    expect(Object.fromEntries(groups.map((group) => [group.label, group.count]))).toEqual(Object.fromEntries(totals));
    expect(groups.at(-1)!.taxon!.kind).toBe("refused");
  });

  it("give the totals, the statuses and the reasons of refusal", () => {
    expect(store.summary("")).toMatchObject({
      total: 1400,
      matched: 1400,
      placed: 1007,
      refused: 393,
      onLeaf: 322,
      statuses: [
        { status: "IdentityFound", count: 322 },
        { status: "MaxResolutionReached", count: 685 },
        { status: "Unclassifiable", count: 393 },
      ],
      refusals: [
        { reason: "notRelated", count: 239 },
        { reason: "lowCoverage", count: 152 },
        { reason: "noDecisiveEvidence", count: 2 },
      ],
    });
  });
});

describe("the filter", () => {
  const count = (filter: string) => store.summary(filter).matched;

  it("takes names, taxa, ranks, statuses, reasons and scores", () => {
    expect(count("is:refused")).toBe(393);
    expect(count('t:"xanthomonas citri"')).toBe(184);
    expect(count("t:xanthomonas")).toBe(1007);
    expect(count("status:IdentityFound")).toBe(322);
    expect(count("reason:lowCoverage")).toBe(152);
    expect(count("rank:species")).toBe(980);
    expect(count("outside is:placed")).toBe(7);
    expect(count("ev>=0")).toBe(1007);
    expect(count("ev>=0 ev<20") + count("ev>=20")).toBe(1007);
    expect(count("nothing-like-this")).toBe(0);
  });

  it("goes to text and back", () => {
    const text = 'q:lane1 t:"Xanthomonas citri" cov>=0.5 is:placed "two words"';
    expect(serializeFilter(parseFilter(text))).toBe(text);
    expect(parseFilter("other:thing")).toEqual([{ kind: "text", value: "other:thing" }]);
    expect(parseFilter("t:")).toEqual([]);
  });

  it("suggests values with their counts", () => {
    expect(store.suggest("", "t", "citri")).toEqual([{ value: "Xanthomonas citri", count: 184 }]);
    expect(store.suggest("is:refused", "status", "")).toEqual([{ value: "Unclassifiable", count: 393 }]);
  });
});

describe("groups and rows", () => {
  it("group by sample with the taxa of each one", () => {
    expect(store.separators()[0]).toBe("|");
    const groups = store.groups({ filter: "", by: "sample", separator: "|" }, 0, 100).groups;
    expect(groups.map(({ key, count }) => [key, count])).toEqual([
      ["reference", 1000],
      ["outside", 400],
    ]);
    expect(groups[1].parts!.at(-1)).toMatchObject({ taxon: { kind: "refused" }, count: 393 });
  });

  it("come in parts, with the open group wherever it is", () => {
    const open = "outside|Xylella_fastidiosa|100";
    const page = store.groups({ filter: "", by: "sample", group: open }, 1390, 1500);
    expect(page.total).toBe(1400);
    expect(page.groups).toHaveLength(10);
    expect(page.open).toMatchObject({ key: open, count: 1 });
  });

  it("sort the rows by a column, with the missing values last and the ties in the order of the file", () => {
    const every = (column: Column, descending: boolean, filter = "") =>
      store.rows({ filter }, 0, 1400, { column, descending }).rows;

    const evidence = every("evidence", true).map((row) => row.scores?.evidence);
    expect(evidence.slice(0, 1007)).toEqual((evidence.slice(0, 1007) as number[]).toSorted((a, b) => b - a));
    expect(evidence.slice(1007).every((value) => value === undefined)).toBe(true);
    expect(every("evidence", false).at(-1)!.scores).toBeUndefined();

    const names = every("query", false, "citri|").map((row) => row.query);
    expect(names.indexOf("reference|Xanthomonas_citri|2")).toBeLessThan(
      names.indexOf("reference|Xanthomonas_citri|10"),
    );

    const results = every("result", true);
    expect(results[0].status).toBe("IdentityFound");
    expect(results[322].status).toBe("MaxResolutionReached");
    expect(results.at(-1)!.status).toBe("Unclassifiable");

    const taxa = every("taxon", true).map((row) => row.taxon.label);
    expect([taxa[0], taxa.at(-1)]).toEqual(["Xanthomonas translucens", "refused"]);

    const ties = every("coverage", true).filter((row) => row.scores?.coverage === 1);
    expect(ties.map((row) => row.index)).toEqual(ties.map((row) => row.index).toSorted((a, b) => a - b));
    expect(store.rows({ filter: "" }, 0, 1).rows[0].index).toBe(0);
  });

  it("give the rows of a group, in the order of the file", () => {
    const { total, rows } = store.rows({ filter: "", by: "taxon", group: "name:Xanthomonas citri" }, 0, 2);
    expect(total).toBe(184);
    expect(rows.map((row) => row.query)).toEqual(["reference|Xanthomonas_citri|1", "reference|Xanthomonas_citri|2"]);
    expect(rows[0].taxon).toMatchObject({ rank: "species", taxid: 346 });
  });

  it("give back the message of a refused query with its own name", () => {
    const row = store.rows({ filter: "outside|Xylella_fastidiosa|7" }, 0, 1).rows[0];
    expect(row.code).toContain('SequenceHeader("outside|Xylella_fastidiosa|7")');
    expect(row.reason).toBe("notRelated");
  });

  it("name a placement without annotations by its clade", () => {
    const own = new ResultStore();
    own.add({
      query: "a",
      code: "MaxResolutionReached: Evidence below threshold",
      placed: true,
      clade: 7,
      annotations: [],
    });
    own.add({ query: "a", code: "Unclassifiable: Insufficient kmers coverage: 3", placed: false, annotations: [] });
    own.add({
      query: "b",
      code: "MaxResolutionReached: Evidence below threshold",
      placed: true,
      clade: 9,
      annotations: [],
    });
    expect(own.groups({ filter: "" }, 0, 100).groups.map(({ key }) => key)).toEqual(["clade:7", "clade:9", "refused"]);
    expect(own.rows({ filter: "is:refused" }, 0, 1).rows[0].code).toBe(
      "Unclassifiable: Insufficient kmers coverage: 3",
    );
  });
});

describe("readCode", () => {
  it.each([
    ["IdentityFound", "leafReached"],
    ["MaxResolutionReached: Query more distant than the clade's leaves", "moreDistantThanLeaves"],
    ["Unclassifiable: Insufficient kmers coverage under the root child 4: 12", "lowCoverageUnderRootChild"],
    ["Unclassifiable: Insufficient kmers coverage: 12", "lowCoverage"],
    ["Unclassifiable: Query sequence has no overlapping kmers with the reference tree", "noOverlap"],
    ["Unclassifiable: Something new", "unknown"],
  ])("%s", (code, reason) => {
    expect(readCode(code).reason).toBe(reason);
  });
});
