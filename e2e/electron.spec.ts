import { _electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** Run `yarn build:electron` first. */

let root: string;
let app: ElectronApplication;
const at = (...parts: string[]) => path.join(root, ...parts);

async function start(...args: string[]): Promise<Page> {
  app = await _electron.launch({
    args: ["--ozone-platform=headless", "--no-sandbox", `--user-data-dir=${at("user")}`, ".", ...args],
  });
  // The notifications of the desktop are recorded in place of being shown.
  await app.evaluate(({ Notification }) => {
    const shown: string[] = ((globalThis as any).shown = []);
    Notification.isSupported = () => true;
    Notification.prototype.show = function () {
      shown.push(this.title);
    };
  });
  const page = await app.firstWindow();
  // Under Playwright, about one start in fifty gives an empty document. Without
  // it, 500 starts of 500 were good.
  await page.waitForURL("app://**");
  if ((await page.locator("script").count()) === 0) await page.reload();
  return page;
}
const shown = () => app.evaluate(() => (globalThis as any).shown as string[]);

test.beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "classeq-ui-e2e-"));
  cpSync("tests/fixtures/detect", root, { recursive: true });
});
test.afterEach(async () => {
  await app.close();
  rmSync(root, { recursive: true, force: true });
});

test("follows a run from before the first file, and opens its records", async () => {
  renameSync(at("output"), at("later"));
  const page = await start("--config", at("detect.yaml"));
  await expect(page.getByRole("status")).toContainText("The output directory does not exist");
  await expect(page.getByTestId("target")).toHaveCount(3);

  mkdirSync(at("output"));
  await expect(page.getByRole("status")).toContainText("Waiting for the first file");

  // As the watcher does: each file is put in place by a rename, the state last.
  for (const name of ["placed", "report.tsv", "files.tsv", "notices.jsonl", "state.json"]) {
    renameSync(at("later", name), at("output", name));
  }
  const citri = page.getByTestId("target").first();
  await expect(citri).toContainText("184 of 160 reads", { timeout: 5000 });
  await expect(citri).toContainText("Found");
  await expect(page.getByTestId("notices")).toContainText("Xanthomonas citri reached 184 reads at sample.fasta");
  await expect(page.getByTestId("clades").getByRole("row", { name: /albilineans/ })).toContainText("200");
  expect(await shown()).toEqual(["Target found: Xanthomonas citri"]);
  const clades = page.getByTestId("clades");
  await clades.getByRole("button", { name: "Name" }).click();
  await expect(clades.getByRole("columnheader", { name: /^Name/ })).toHaveAttribute("aria-sort", "ascending");
  const names = await clades.locator("tbody td:first-child").allTextContents();
  expect(names).toEqual(names.toSorted((one, other) => one.localeCompare(other)));

  await page.getByRole("link", { name: /Open the 1,007 records/ }).click();
  await expect(page.getByTestId("groups").getByRole("button")).toHaveCount(6);
  await expect(page.getByText("Counted by the watcher, not kept")).toBeVisible();
  await expect(page.getByText("393", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Back to the monitor" }).click();
  await expect(citri).toContainText("184 of 160 reads");
});

test("does not notify what was found before it was opened", async () => {
  const page = await start("--config", at("detect.yaml"));
  await expect(page.getByTestId("target").first()).toContainText("Found");

  const state = JSON.parse(readFileSync(at("output/state.json"), "utf8"));
  state.files.push({ ...state.files[0], name: "second.fasta", placed: undefined, error: "neither FASTA nor FASTQ" });
  writeFileSync(at("output/state.partial"), JSON.stringify(state));
  renameSync(at("output/state.partial"), at("output/state.json"));
  await expect(page.getByTestId("files")).toContainText("neither FASTA nor FASTQ", { timeout: 5000 });
  expect(await shown()).toEqual([]);
});

test("names what is wrong in a configuration, and keeps the ones that opened", async () => {
  writeFileSync(at("bad.yaml"), "directory: a\npattern: '*'\n");
  let page = await start("--config", at("bad.yaml"));
  await expect(page.getByRole("alert").first()).toContainText('bad.yaml: the field "output" is missing');
  await app.close();

  page = await start("--config", at("detect.yaml"));
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: at("detect.yaml") }).click();
  await expect(page.getByTestId("target")).toHaveCount(3);
});

test("gives the page no way to the disk", async () => {
  const page = await start("--config", at("detect.yaml"));
  await expect(page.getByTestId("target")).toHaveCount(3);
  const status = (address: string) =>
    page.evaluate(
      (url) =>
        fetch(url).then(
          (r) => r.status,
          () => 0,
        ),
      address,
    );

  expect(await page.evaluate(() => typeof (globalThis as any).require)).toBe("undefined");
  expect(await status("app://classeq/%2e%2e%2fpackage.json")).toBe(404);
  expect(await status("app://classeq/..%2f..%2fpackage.json")).toBe(404);
  expect(await status("app://classeq/placed?file=../state&database=xan-gyrb")).toBe(404);
  expect(await status(`file://${at("detect.yaml")}`)).toBe(0);
  expect(await page.evaluate((file) => window.classeq!.open(file), at("annotations.yaml"))).toMatchObject({
    ok: false,
  });
});
