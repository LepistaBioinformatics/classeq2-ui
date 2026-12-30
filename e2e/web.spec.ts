import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const fixture = (name: string) => `tests/fixtures/${name}`;
const open = async (page: Page, file: Parameters<ReturnType<Page["getByTestId"]>["setInputFiles"]>[0]) => {
  await page.goto("./");
  await page.getByTestId("file").setInputFiles(file);
};
const groups = (page: Page) => page.getByTestId("groups").getByRole("button");

for (const name of ["xan-gyrb.jsonl", "xan-gyrb.yaml"]) {
  test(`shows the taxa of ${name} and sends nothing`, async ({ page }) => {
    await page.goto("./");
    const requests: { url: string; body: string | null }[] = [];
    page.on("request", (request) => requests.push({ url: request.url(), body: request.postData() }));
    await page.getByTestId("file").setInputFiles(fixture(name));

    await expect(groups(page)).toHaveCount(7);
    await expect(groups(page).first()).toContainText("Xanthomonas albilineans");
    await expect(page.getByRole("button", { name: /Xanthomonas citri.*184 records/ })).toBeVisible();
    await expect(groups(page).last()).toContainText(/refused.*393 records/);

    // Only files of the site are read: no other server, nothing sent, nothing of the result in an address.
    const elsewhere = requests.filter(({ url }) => !/^(blob:)?http:\/\/127\.0\.0\.1:4173\//.test(url));
    expect(elsewhere).toEqual([]);
    expect(requests.filter(({ url, body }) => body !== null || /xan|gyrb/i.test(url))).toEqual([]);
  });
}

test("opens the example, a group and a record, and goes back", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Open an example" }).click();
  await page.getByRole("button", { name: /Xanthomonas citri/ }).click();
  await page.getByRole("button", { name: "Show the details of reference|Xanthomonas_citri|6" }).click();
  await expect(page.getByText("GCF_002759335.2", { exact: true })).toBeVisible();
  await expect(page.getByText("The descent ended at a leaf of the reference tree.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // The address alone gives the same view.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Xanthomonas citri" })).toBeVisible();
  await page.getByRole("button", { name: "All taxa" }).click();
  await expect(groups(page)).toHaveCount(7);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Xanthomonas citri" })).toBeVisible();
});

test("filters by typing, by suggestion and by button, and keeps the filter in the address", async ({ page }) => {
  await open(page, fixture("xan-gyrb.jsonl"));
  const box = page.getByRole("combobox", { name: "Filter the records" });
  await box.fill("t:ory");
  await page.getByRole("option", { name: /Xanthomonas oryzae/ }).click();
  await expect(groups(page)).toHaveCount(1);
  await expect(page).toHaveURL(/f=t%3A%22Xanthomonas\+oryzae%22/);

  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("button", { name: "Refused", exact: true }).click();
  await expect(groups(page)).toHaveCount(1);
  await box.fill("nothing-like-this");
  await box.press("Enter");
  await expect(page.getByText("No record matches the filter.")).toBeVisible();
  await page.getByRole("button", { name: "Clear the filter" }).click();
  await expect(groups(page)).toHaveCount(7);
});

test("groups by sample and lists the records", async ({ page }) => {
  await open(page, fixture("xan-gyrb.jsonl"));
  await page.getByRole("button", { name: "By sample" }).click();
  await expect(groups(page)).toHaveCount(2);
  await expect(groups(page).first()).toContainText("1,000 records");

  await page.getByRole("button", { name: "Records", exact: true }).click();
  const list = page.getByTestId("records");
  await expect(list.getByRole("button").first()).toContainText("reference|Xanthomonas_citri|1");
  // Only the rows on screen are drawn.
  expect(await list.getByRole("button").count()).toBeLessThan(60);
  await list.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await expect(list.getByText("outside|Dyella_telluris|100")).toBeVisible();
});

test("switches the view inside the filter box", async ({ page }) => {
  await open(page, fixture("no-evidence-rule.jsonl"));
  const box = page.getByTestId("filter");
  await box.getByRole("button", { name: "Records" }).click();
  await expect(page.getByTestId("records")).toBeVisible();
  await box.getByRole("button", { name: "By sample" }).click();
  await expect(box.getByRole("combobox", { name: "Sample name ends at the first" })).toBeVisible();
});

test("tells in the switch what is on screen", async ({ page }) => {
  await open(page, fixture("xan-gyrb.jsonl"));
  const view = (name: string) => page.getByTestId("filter").getByRole("button", { name, exact: true });
  for (const [from, back] of [
    ["By taxon", "All taxa"],
    ["By sample", "All samples"],
  ]) {
    await view(from).click();
    await expect(view(from)).toHaveAttribute("aria-pressed", "true");
    await groups(page).first().click();
    await expect(page.getByTestId("records")).toBeVisible();
    await expect(view("Records")).toHaveAttribute("aria-pressed", "true");
    await expect(view(from)).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("button", { name: back }).click();
    await expect(view(from)).toHaveAttribute("aria-pressed", "true");
  }
});

for (const [width, reduced] of [
  [1600, false],
  [390, false],
  [1600, true],
] as const) {
  test(`opens a record at the side, ${width} px${reduced ? ", without movement" : ""}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
    await open(page, fixture("xan-gyrb.jsonl"));
    await page.getByTestId("filter").getByRole("button", { name: "Records" }).click();
    const name = "reference|Xanthomonas_citri|6";
    const row = page.getByRole("button", { name: `Show the details of ${name}`, exact: true });
    await row.click();

    const drawer = page.getByRole("dialog", { name });
    await drawer.evaluate((element) => Promise.all(element.getAnimations().map(({ finished }) => finished)));
    const box = (await drawer.boundingBox())!;
    const content = (await drawer.getByRole("definition").last().boundingBox())!;
    expect(box.x + box.width).toBeCloseTo(width, 0);
    if (width === 390) expect(box.width).toBe(390);
    else {
      expect(box.width).toBeGreaterThan(width / 2);
      expect(content.x + content.width - box.x).toBeLessThanOrEqual(width / 2);
    }

    if (width === 390) await drawer.getByRole("button", { name: "Close the details" }).click();
    else await page.mouse.click(100, 400);
    await expect(drawer).toHaveCount(0);
    await expect(row).toBeFocused();
  });
}

test("draws the result of a record, and tells it on hover", async ({ page }) => {
  await open(page, fixture("xan-gyrb.jsonl"));
  const records = page.getByTestId("filter").getByRole("button", { name: "Records" });
  await records.click();
  const dots = (query: string) =>
    page.getByRole("button", { name: `Show the details of ${query}`, exact: true }).locator("[data-dots]");
  await expect(dots("reference|Xanthomonas_citri|6")).toHaveAttribute("data-dots", "3");
  await expect(dots("reference|Xanthomonas_citri|1")).toHaveAttribute("data-dots", "2");
  await expect(page.getByTestId("records").getByText("Leaf reached")).toHaveCount(0);

  await dots("reference|Xanthomonas_citri|6").hover();
  await expect(page.getByRole("tooltip")).toHaveText("Leaf reached");
  await dots("reference|Xanthomonas_citri|1").hover();
  await expect(page.getByRole("tooltip")).toHaveText("Evidence below threshold");
  await page.mouse.move(0, 0);
  await expect(page.getByRole("tooltip")).toHaveCount(0);

  await page.getByRole("button", { name: "Refused", exact: true }).click();
  await expect(page.getByTestId("records").locator("[data-dots]").first()).toHaveAttribute("data-dots", "0");

  await open(page, fixture("no-evidence-rule.jsonl"));
  await records.click();
  await expect(page.getByTestId("records").locator('[data-dots="1"]').first()).toBeVisible();
});

test("puts the totals beside the records on a large screen, and above them on a small one", async ({ page }) => {
  await open(page, fixture("xan-gyrb.jsonl"));
  const totals = page.getByRole("complementary");
  const filter = page.getByTestId("filter");
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(totals).toContainText("1,007");
  let [a, b] = [(await totals.boundingBox())!, (await filter.boundingBox())!];
  expect(a.x + a.width).toBeLessThanOrEqual(b.x);
  await page.setViewportSize({ width: 800, height: 800 });
  [a, b] = [(await totals.boundingBox())!, (await filter.boundingBox())!];
  expect(a.y + a.height).toBeLessThanOrEqual(b.y);
});

test("sorts the records by a column, and keeps the order in the address", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Open an example" }).click();
  await page.getByTestId("filter").getByRole("button", { name: "Records" }).click();
  const first = page.getByTestId("records").getByRole("button").first();
  const evidence = page.getByRole("button", { name: /^Evidence/ });
  await expect(first).toContainText("reference|Xanthomonas_citri|1");

  await evidence.click();
  await expect(evidence).toHaveAccessibleName("Evidence descending");
  await expect(first).not.toContainText("reference|Xanthomonas_citri|1");
  await expect(evidence).toBeFocused();
  const most = await first.textContent();
  await page.reload();
  await expect(first).toHaveText(most!);

  await evidence.click();
  await expect(evidence).toHaveAccessibleName("Evidence ascending");
  await evidence.click();
  await expect(first).toContainText("reference|Xanthomonas_citri|1");

  await page.getByRole("button", { name: /^Query/ }).click();
  await expect(first).toContainText("outside|Dyella_telluris|1");
});

test("shows the count of each status", async ({ page }) => {
  await open(page, fixture("no-evidence-rule.jsonl"));
  await expect(page.getByText("On one sequence: 18", { exact: true })).toBeVisible();
  await expect(page.getByText("Tied: 42", { exact: true })).toBeVisible();
});

test("cuts many samples in pages", async ({ page }) => {
  const line = (n: number) =>
    JSON.stringify({ query: `read${n}`, code: "Unclassifiable: Insufficient kmers coverage: 3" });
  const text = Array.from({ length: 10_050 }, (_, n) => line(n + 1)).join("\n");
  await open(page, { name: "many.jsonl", mimeType: "text/plain", buffer: Buffer.from(text) });
  await page.getByRole("button", { name: "By sample" }).click();
  await expect(page.getByText("1 to 10,000 of 10,050")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(groups(page).first()).toContainText("read10001");
  await groups(page).first().click();
  await expect(page.getByRole("heading", { name: "read10001" })).toBeVisible();
});

test("saves what is on screen as TSV", async ({ page }) => {
  await open(page, fixture("xan-gyrb.jsonl"));
  const save = async () => {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export TSV" }).click(),
    ]);
    const lines = readFileSync(await download.path(), "utf8").trim().split("\n");
    return { name: download.suggestedFilename(), lines };
  };

  const taxa = await save();
  expect(taxa.name).toBe("xan-gyrb.taxon.tsv");
  expect(taxa.lines).toHaveLength(8);

  await page.getByRole("button", { name: "By sample" }).click();
  await expect(groups(page)).toHaveCount(2);
  expect((await save()).name).toBe("xan-gyrb.sample.tsv");

  await page.getByRole("button", { name: "Records", exact: true }).click();
  await page.getByRole("button", { name: "Refused", exact: true }).click();
  await expect(page.getByTestId("chip")).toHaveText("is:refused");
  await expect.poll(async () => (await save()).lines.length).toBe(394);
});

test("draws the taxa, the samples and the reasons", async ({ page }) => {
  await open(page, fixture("xan-gyrb.jsonl"));
  await page.getByRole("button", { name: "Charts" }).click();
  await expect(page.getByTestId("chart-taxa").getByRole("listitem")).toHaveCount(6);
  await expect(page.getByTestId("chart-reasons").getByRole("listitem")).toHaveText([/239/, /152/, /2/]);
  await expect(page.getByTestId("chart-samples").getByRole("listitem")).toHaveText([/reference/, /outside/]);

  await page.getByTestId("chart-taxa").getByText("Xanthomonas citri").hover();
  await expect(page.getByRole("tooltip")).toContainText("184 records");
  await page.getByRole("button", { name: "Placed", exact: true }).click();
  await expect(page.getByText("No read was refused.")).toBeVisible();
});

test("draws the reads on the tree of the database, and goes to the records of a clade", async ({ page }) => {
  await open(page, fixture("xan-gyrb.jsonl"));
  await page.getByRole("button", { name: "Tree" }).click();
  await expect(page.getByText("--only-tree -f json")).toBeVisible();

  const tree = readFileSync("public/examples/xan-gyrb.tree.json", "utf8");
  const choose = (text: string) =>
    page.getByTestId("tree-file").setInputFiles({ name: "tree.json", mimeType: "", buffer: Buffer.from(text) });
  await choose("no");
  await expect(page.getByRole("alert").first()).toContainText("is not a tree");
  await choose(tree.replaceAll("GCF_", "ABC_"));
  await expect(page.getByRole("alert").first()).toContainText("another database");
  await choose(tree);

  const citri = page.getByRole("button", { name: "Xanthomonas citri clade 82" });
  await expect(citri).toHaveAttribute("aria-expanded", "true");
  await citri.press("Enter");
  await expect(citri).toHaveAttribute("aria-expanded", "false");

  await page.getByRole("link", { name: /records of clade 70/ }).press("Enter");
  await expect(page.getByTestId("chip")).toHaveText("clade:70");
  await expect(page.getByTestId("records")).toContainText("Xanthomonas oryzae");
  await page.goBack();
  await expect(page.getByTestId("tree")).toBeVisible();
  await expect(citri).toHaveAttribute("aria-expanded", "false");
});

for (const locale of ["en-US", "pt-BR"]) {
  test.describe(`on a small screen in ${locale}`, () => {
    test.use({ locale, viewport: { width: 390, height: 800 } });

    test("fits the width in every view", async ({ page }) => {
      await open(page, fixture("xan-gyrb.jsonl"));
      const views = page.getByTestId("filter").getByRole("group").getByRole("button");
      await expect(views).toHaveCount(5);
      for (const view of await views.all()) {
        await view.click();
        await expect(view).toHaveAttribute("aria-pressed", "true");
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
        const { x, width } = (await view.boundingBox())!;
        expect(x + width).toBeLessThanOrEqual(390);
      }
    });
  });
}

test("opens the example with its tree", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Open an example" }).click();
  await page.getByRole("button", { name: "Tree" }).click();
  await expect(page.getByTestId("tree")).toContainText("GCF_013388375.1");
});

test("tells what is wrong with a file", async ({ page }) => {
  await open(page, { name: "reads.fasta", mimeType: "text/plain", buffer: Buffer.from(">a\nACGT\n") });
  await expect(page.getByRole("alert").filter({ hasText: "reads.fasta is not a result of cls place" })).toBeVisible();
  await page.getByTestId("file").setInputFiles({ name: "none.yaml", mimeType: "text/plain", buffer: Buffer.from("") });
  await expect(page.getByText("none.yaml is empty.")).toBeVisible();

  const text = readFileSync(fixture("xan-gyrb.jsonl"), "utf8").slice(0, 5000);
  await page
    .getByTestId("file")
    .setInputFiles({ name: "cut.jsonl", mimeType: "text/plain", buffer: Buffer.from(text) });
  await expect(page.getByText(/1 record could not be read .*line 8/)).toBeVisible();
});

test("tells that an address cannot be read", async ({ page }) => {
  await page.goto("./?p=examples/missing.jsonl");
  await expect(page.getByText(/missing\.jsonl could not be read/)).toBeVisible();
  await page.goto("./?p=javascript:alert(1)");
  await expect(page.getByText(/The address in the link is not valid/)).toBeVisible();
});

test("shows names as text", async ({ page }) => {
  const name = '<img src=x onerror="window.broken=1">';
  const record = {
    query: name,
    code: "IdentityFound",
    annotations: [{ clade: 1, meta: [{ SciName: name }] }],
    placement: { status: "IdentityFound", clade: { id: 1, kind: "LEAF", name }, one: 1, rest: 0 },
  };
  await open(page, { name: "x.jsonl", mimeType: "text/plain", buffer: Buffer.from(JSON.stringify(record)) });
  await expect(groups(page).first()).toContainText(name);
  expect(await page.evaluate(() => "broken" in window)).toBe(false);
});

test("says that the monitor is in the desktop application", async ({ page }) => {
  await page.goto("./monitor/");
  await expect(page.getByRole("heading", { name: "The monitor is part of the desktop application" })).toBeVisible();
});

test.describe("in another language", () => {
  test.use({ locale: "pt-PT" });

  test("speaks the language of the browser, and keeps the one that was chosen", async ({ page }) => {
    await open(page, fixture("xan-gyrb.jsonl"));
    await expect(page.getByRole("button", { name: /Xanthomonas citri.*184 registros/ })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await page.getByLabel("Idioma").selectOption("zh-CN");
    await expect(page.getByRole("button", { name: /Xanthomonas citri.*184 条记录/ })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "打开 classeq2 结果" })).toBeVisible();
  });
});
