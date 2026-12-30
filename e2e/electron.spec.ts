import { _electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** Run `yarn build:electron` first. */

let root: string;
let app: ElectronApplication;
const at = (...parts: string[]) => path.join(root, ...parts);

let language = "en";

async function start(...args: string[]): Promise<Page> {
  app = await _electron.launch({
    env: { ...process.env, HOME: root, PATH: `${at("bin")}:/usr/bin:/bin`, LANGUAGE: language } as Record<string, string>,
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
  language = "en";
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
  await expect(page.getByTestId(/^(older-)?target$/)).toHaveCount(3);

  mkdirSync(at("output"));
  await expect(page.getByRole("status")).toContainText("Waiting for the first file");

  // As the watcher does: each file is put in place by a rename, the state last.
  for (const name of ["placed", "report.tsv", "files.tsv", "notices.jsonl", "state.json"]) {
    renameSync(at("later", name), at("output", name));
  }
  utimesSync(at("output/state.json"), new Date(), new Date());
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
  await expect(page.getByTestId(/^(older-)?target$/)).toHaveCount(3);
});

const addWatcher = () => {
  mkdirSync(at("bin"));
  cpSync("tests/fixtures/cls-watcher", at("bin/cls-watcher"));
  chmodSync(at("bin/cls-watcher"), 0o755);
};
/** Answers the question of the window, with the index of the button, and records it. */
const answer = (response: number) =>
  app.evaluate(({ dialog }, index) => {
    dialog.showMessageBox = (async (_window: unknown, options: { message: string }) => {
      ((globalThis as any).asked ??= []).push(options.message);
      return { response: index, checkboxChecked: false };
    }) as unknown as typeof dialog.showMessageBox;
  }, response);
const closeWindow = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());

test("warns when the watcher is not installed, and finds it once it is", async () => {
  const page = await start("--config", at("detect.yaml"));
  await expect(page.getByTestId("watcher")).toContainText("cls-watcher was not found");
  await expect(page.getByRole("alert").first()).toContainText("cargo install classeq-watcher");
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeDisabled();

  addWatcher();
  await expect(page.getByTestId("watcher")).toContainText("Watcher stopped", { timeout: 5000 });
});

test("starts the watcher, asks at closing, and finds it again", async () => {
  addWatcher();
  let page = await start("--config", at("detect.yaml"));
  const watcher = () => page.getByTestId("watcher");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(watcher()).toContainText("Watcher running");
  await expect(page.getByTestId("log")).toContainText("INFO Watching for files of reads", { timeout: 5000 });

  await answer(2);
  await closeWindow();
  await expect.poll(() => app.evaluate(() => (globalThis as any).asked)).toEqual(["The watcher is running"]);
  await expect(watcher()).toContainText("Watcher running");
  await answer(0);
  const left = app.waitForEvent("close");
  await closeWindow();
  await left;

  page = await start("--config", at("detect.yaml"));
  await expect(watcher()).toContainText("Watcher running");
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Restart" }).click();
  await expect(page.getByRole("button", { name: "Restart" })).toBeEnabled({ timeout: 8000 });
  await expect(watcher()).toContainText("Watcher running");
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(watcher()).toContainText("Watcher stopped", { timeout: 5000 });
});

test("shows why the watcher could not go on", async () => {
  addWatcher();
  const text = readFileSync(at("detect.yaml"), "utf8");
  writeFileSync(at("detect.yaml"), text.replace("database: xan-gyrb.cls", "database: nope.cls"));
  const page = await start("--config", at("detect.yaml"));
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("alert").first()).toContainText("No such file or directory", { timeout: 5000 });
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();
});

test("fits what is watched in the window, and goes back to it", async () => {
  const page = await start("--config", at("detect.yaml"));
  for (const [width, height] of [
    [1920, 1000],
    [1280, 800],
    [900, 600],
  ]) {
    await page.setViewportSize({ width, height });
    const box = await page.getByTestId("overview").boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(height + 1);
    for (const part of ["target", "clades", "notices", "latest"]) {
      await expect(page.getByTestId(part).first()).toBeInViewport({ ratio: 0.5 });
    }
  }
  const top = page.getByRole("button", { name: "Back to the top" });
  await expect(top).toHaveCount(0);
  await page.getByRole("button", { name: "All files" }).click();
  await expect(page.getByTestId("files")).toBeInViewport();
  await page.getByRole("button", { name: "Log of the watcher" }).click();
  await expect(page.getByText("The log is shown for a watcher started here")).toBeInViewport();
  await top.click();
  await expect(top).toHaveCount(0);
  await expect(page.getByTestId("watcher")).toBeInViewport();
});

test("gives the page no way to the disk", async () => {
  const page = await start("--config", at("detect.yaml"));
  await expect(page.getByTestId(/^(older-)?target$/)).toHaveCount(3);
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

test("counts the reads of the targets by file", async () => {
  const page = await start("--config", at("detect.yaml"));
  await expect(page.getByRole("img", { name: /^Xanthomonas citri: 184 reads/ }).last()).toBeAttached({ timeout: 5000 });
  await page.getByRole("button", { name: "Targets by file" }).click();
  await expect(page.getByTestId("target-charts")).toBeInViewport();
});

test("speaks the language of the computer, or the one that was chosen", async () => {
  language = "pt_BR";
  const page = await start("--config", at("detect.yaml"));
  await expect(page.getByTestId("target").first()).toContainText("184 de 160 leituras");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await page.getByLabel("Idioma").selectOption("es");
  await expect(page.getByTestId("target").first()).toContainText("184 de 160 lecturas");
  await page.reload();
  await expect(page.getByTestId("target").first()).toContainText("184 de 160 lecturas");
});

test("saves the counts of a result as TSV", async () => {
  const page = await start();
  await page.getByRole("link", { name: "Explorer" }).click();
  await page.getByTestId("file").setInputFiles("tests/fixtures/xan-gyrb.jsonl");
  const saved = app.evaluate(
    ({ session }, file) =>
      new Promise<string>((resolve) =>
        session.defaultSession.once("will-download", (_event, item) => {
          item.setSavePath(file);
          item.once("done", (_done, state) => resolve(`${item.getFilename()} ${state}`));
        }),
      ),
    at("saved.tsv"),
  );
  await page.getByRole("button", { name: "Export TSV" }).click();
  expect(await saved).toBe("xan-gyrb.taxon.tsv completed");
  expect(readFileSync(at("saved.tsv"), "utf8")).toContain("Xanthomonas citri\tspecies\t346\t184");
});

test("shows the target found last first, and the older ones going by below", async () => {
  const state = JSON.parse(readFileSync(at("output/state.json"), "utf8"));
  const [notice] = state.notices;
  // Five more targets by clade; the last three are found, one after the other.
  const more = [70, 1, 2, 3, 4];
  writeFileSync(
    at("detect.yaml"),
    `${readFileSync(at("detect.yaml"), "utf8").trimEnd()}\n${more.map((clade) => `      - clade: ${clade}\n        minReads: 7`).join("\n")}\n`,
  );
  state.notices.push(
    ...[2, 3, 4].map((clade, index) => ({
      ...notice,
      target: `clade ${clade}`,
      clades: [clade],
      time: new Date(Date.parse(notice.time) + (index + 1) * 60_000).toISOString(),
    })),
  );
  writeFileSync(at("output/state.json"), JSON.stringify(state));

  const page = await start("--config", at("detect.yaml"));
  await page.setViewportSize({ width: 1280, height: 800 });
  const large = page.getByTestId("target");
  await expect(large.first()).toContainText("clade 4");
  await expect(large.nth(1)).toContainText("clade 3");
  const older = page.getByTestId("older-targets").getByTestId("older-target");
  await expect.poll(async () => (await large.count()) + (await older.count())).toBe(8);
  await expect(page.getByTestId("older-targets")).toContainText("Xanthomonas citri184 / 160");

  for (const [width, height] of [
    [1920, 1000],
    [900, 600],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(older.first()).toBeAttached();
    const panel = page.getByRole("group", { name: "Other targets" });
    await expect(panel).toBeInViewport({ ratio: 0.95 });
  }

  // Few cards or many, the row moves by one copy, so that its end meets its start.
  for (const width of [900, 1280, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    const jump = () =>
      page.getByTestId("older-targets").evaluate((copy) => {
        const row = copy.parentElement!;
        const next = copy.nextElementSibling as HTMLElement;
        return Math.abs(row.getBoundingClientRect().width / 2 - (next.offsetLeft - (copy as HTMLElement).offsetLeft));
      });
    await expect.poll(jump).toBeLessThan(1);
  }

  const place = () => page.getByTestId("older-targets").evaluate((row) => row.getBoundingClientRect().x);
  const before = await place();
  await expect.poll(place).toBeLessThan(before);

  const rate = () =>
    page.getByTestId("older-targets").evaluate((copy) => copy.parentElement!.getAnimations()[0].playbackRate);
  await page.getByRole("button", { name: "Move the row faster" }).click();
  await expect.poll(rate).toBe(10);
  await large.first().hover();
  await expect.poll(rate).toBe(1);
});
