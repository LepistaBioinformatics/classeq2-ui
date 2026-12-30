import { app, BrowserWindow, dialog, ipcMain, net, Notification, protocol, shell } from "electron";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";
import type { MonitorView, NoticeView, OpenResult } from "../src/lib/detect/types";
import { Follower, readConfig, type DetectConfig } from "./detect";
import { LOCALES, translator, type MessageKey } from "../src/i18n/messages";
import { ANOTHER, isWatcher, MISSING, SILENT, WatcherControl, type Started } from "./watcher";

const ORIGIN = "app://classeq";
/** The address of `next dev`, given by electron/dev.mjs. A packaged application does not look at it. */
const DEV = app.isPackaged ? undefined : process.env.CLASSEQ_DEV;
if (DEV) app.setPath("userData", `${app.getPath("userData")}-dev`);
const SITE = path.join(__dirname, "..", "out");
const POLL_MS = 2000;
const RECENT_MAX = 8;

/** Next writes its start-up data in inline scripts, hence 'unsafe-inline'. */
const POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "worker-src 'self' blob:",
  "connect-src 'self' https: http:",
  "object-src 'none'",
  "base-uri 'none'",
].join("; ");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

interface Settings {
  /** Configurations opened before, the last one first, with the directory of their relative paths. */
  recent: { path: string; base?: string }[];
  /** Where the user said that `cls-watcher` is. */
  watcher?: string;
  /** The watchers started here that were at work. */
  started: Started[];
}

const settingsPath = () => path.join(app.getPath("userData"), "settings.json");

function readSettings(): Settings {
  try {
    const { recent, watcher, started } = JSON.parse(readFileSync(settingsPath(), "utf8")) as Partial<Settings>;
    return {
      recent: Array.isArray(recent) ? recent.filter((item) => typeof item?.path === "string") : [],
      watcher: typeof watcher === "string" ? watcher : undefined,
      started: Array.isArray(started) ? started.filter((item) => typeof item?.pid === "number") : [],
    };
  } catch {
    // The first start, or a file that is not ours to repair.
    return { recent: [], started: [] };
  }
}

/** Without a pause between reading and writing, so that two changes at once are both kept. */
function changeSettings(change: Partial<Settings>) {
  mkdirSync(path.dirname(settingsPath()), { recursive: true });
  writeFileSync(settingsPath(), JSON.stringify({ ...readSettings(), ...change }, null, 2));
}

let window: BrowserWindow | undefined;
let follower: Follower | undefined;
let control: WatcherControl;
let timer: NodeJS.Timeout | undefined;
/** The answer to the last request to open, so that a page that loads later sees it. */
let lastOpen: OpenResult | null = null;

/** In the language of the page, which tells it when it loads and when the user changes it. */
let { t } = translator("en");
const ANSWERS: Record<string, MessageKey> = {
  [MISSING]: "monitor.watcher.missing",
  [ANOTHER]: "desktop.another",
  [SILENT]: "desktop.silent",
};
const say = (answer: string) => (answer in ANSWERS ? t(ANSWERS[answer]) : answer);

function notify(title: string, body: string) {
  if (!Notification.isSupported()) return;
  const notification = new Notification({ title, body });
  notification.on("click", () => {
    window?.show();
    window?.focus();
  });
  notification.show();
}

const notifyFound = ({ target, reads, database, file }: NoticeView) =>
  notify(t("desktop.found", { target }), t("desktop.foundText", { reads, database, file }));

/** Looks at the files and at the process, and tells the page what changed. */
async function look(current: Follower) {
  const [{ raised }, seen] = await Promise.all([current.poll(), control.look(current.config)]);
  if (follower !== current) return;

  const before = lastOpen?.ok ? lastOpen.snapshot : undefined;
  const watcher = { ...seen, error: seen.error && say(seen.error) };
  const snapshot: MonitorView = { ...current.snapshot, watcher };
  if (watcher.state === "failed" && before && before.watcher.state !== "failed") {
    notify(t("desktop.ended"), watcher.error ?? "");
  }
  raised.forEach(notifyFound);

  if (!before || !isDeepStrictEqual(before, snapshot)) {
    lastOpen = { ok: true, snapshot };
    window?.webContents.send("monitor:snapshot", snapshot);
  }
}

async function tick(current: Follower) {
  await look(current);
  void rest(current);
}

/** The slow part, for which the first view does not wait. */
async function rest(current: Follower) {
  if (await current.readHistory()) await look(current);
  if (follower === current) timer = setTimeout(() => void tick(current), POLL_MS);
}

function stop() {
  clearTimeout(timer);
  follower = undefined;
  lastOpen = null;
}

async function open(file: string, givenBase?: string): Promise<OpenResult> {
  const config = path.resolve(file);
  const { recent } = readSettings();
  const base = givenBase ?? recent.find((item) => item.path === config)?.base;

  try {
    const next = new Follower(await readConfig(config, base));
    stop();
    follower = next;
    await tick(next);
    changeSettings({
      recent: [{ path: config, base }, ...recent.filter((item) => item.path !== config)].slice(0, RECENT_MAX),
    });
  } catch (error) {
    const failure: OpenResult = { ok: false, error: (error as Error).message };
    if (!follower) lastOpen = failure;
    return failure;
  }

  return lastOpen ?? { ok: false, error: `Closed while it was opened: ${config}` };
}

function handleMonitor() {
  ipcMain.on("app:language", (_event, chosen: unknown) => {
    const locale = LOCALES.find((known) => known === chosen);
    if (locale) ({ t } = translator(locale));
  });
  ipcMain.handle("monitor:current", () => lastOpen);
  ipcMain.handle("monitor:recent", () => readSettings().recent.map((item) => item.path));
  ipcMain.handle("monitor:open", (_event, file: unknown) => {
    // The page may only ask for a configuration that the user chose before.
    const known = readSettings().recent.some((item) => item.path === file);
    if (typeof file !== "string" || !known) return { ok: false, error: `Not a recent configuration: ${String(file)}` };
    return open(file);
  });
  ipcMain.handle("monitor:choose", async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(window!, {
      title: t("desktop.openConfig"),
      properties: ["openFile"],
      filters: [
        { name: "YAML", extensions: ["yaml", "yml"] },
        { name: t("desktop.allFiles"), extensions: ["*"] },
      ],
    });
    return canceled ? null : open(filePaths[0]);
  });
  ipcMain.handle("monitor:choose-base", async () => {
    if (!follower) return null;
    const { config } = follower;
    const { canceled, filePaths } = await dialog.showOpenDialog(window!, {
      title: t("desktop.base"),
      defaultPath: config.base,
      properties: ["openDirectory"],
    });
    return canceled ? null : open(config.path, filePaths[0]);
  });
  ipcMain.handle("monitor:close", stop);
  /** The file may have changed since it was opened, and the watcher reads it as it is now. */
  const startWith = async (begin: (before: DetectConfig, now: DetectConfig) => Promise<string | undefined>) => {
    if (!follower) return null;
    const before = follower.config;
    const opened = await open(before.path, before.base);
    if (!opened.ok) return opened;
    const error = await begin(before, follower.config);
    if (error !== undefined) return { ok: false, error: say(error) };
    if (follower) await look(follower);
    return lastOpen;
  };
  ipcMain.handle("monitor:start-watcher", () => startWith((_before, now) => control.start(now)));
  ipcMain.handle("monitor:restart-watcher", () => startWith((before, now) => control.restart(before, now)));
  ipcMain.handle("monitor:stop-watcher", async () => {
    if (!follower) return null;
    await control.stop(follower.config);
    await look(follower);
    return lastOpen;
  });
  ipcMain.handle("monitor:choose-watcher", async () => {
    if (!follower) return null;
    const { canceled, filePaths } = await dialog.showOpenDialog(window!, {
      title: t("desktop.whereWatcher"),
      properties: ["openFile", "showHiddenFiles"],
    });
    if (canceled) return null;
    if (!(await isWatcher(filePaths[0]))) return { ok: false, error: t("desktop.notWatcher", { file: filePaths[0] }) };
    control.choose(filePaths[0]);
    changeSettings({ watcher: filePaths[0] });
    await look(follower);
    return lastOpen;
  });
}

/** Asks what to do with the watchers started here. Gives false when the window must stay. */
async function mayClose(): Promise<boolean> {
  const own = await control.own();
  if (own.length === 0) return true;

  const { response } = await dialog.showMessageBox(window!, {
    type: "question",
    message: t("desktop.closing", { count: own.length }),
    detail: t("desktop.closingText"),
    buttons: [t("desktop.leave"), t("desktop.stop"), t("desktop.cancel")],
    defaultId: 0,
    cancelId: 2,
  });
  if (response === 1) for (const watcher of own) await control.stop(watcher);
  return response !== 2;
}

/** Serves the exported site, and the placed records of the open configuration. */
async function serve(request: Request): Promise<Response> {
  const missing = () => new Response("Not found", { status: 404 });
  const url = new URL(request.url);
  if (url.origin !== ORIGIN && `${url.protocol}//${url.host}` !== ORIGIN) return missing();

  if (url.pathname === "/placed") {
    const placed = follower?.placedPath(url.searchParams.get("file") ?? "", url.searchParams.get("database") ?? "");
    if (!placed) return missing();
    const records = await net.fetch(pathToFileURL(placed).href).catch(missing);
    return DEV ? new Response(records.body, { headers: { "Access-Control-Allow-Origin": DEV } }) : records;
  }

  let file = path.join(SITE, decodeURIComponent(url.pathname));
  if (file !== SITE && !file.startsWith(SITE + path.sep)) return missing();
  if ((await stat(file).catch(() => undefined))?.isDirectory()) file = path.join(file, "index.html");

  const response = await net.fetch(pathToFileURL(file).href).catch(() => undefined);
  if (!response?.ok) return missing();
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", POLICY);
  return new Response(response.body, { headers });
}

function createWindow(start: string) {
  window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: "classeq2 UI",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // The packages hold one language of Chromium, so the page alone would always see English.
      additionalArguments: [`--languages=${app.getPreferredSystemLanguages().join(",")}`],
    },
  });

  const external = (url: string) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
  };
  window.webContents.setWindowOpenHandler(({ url }) => {
    external(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith(`${DEV ?? ORIGIN}/`)) return;
    event.preventDefault();
    external(url);
  });
  let asking = false;
  window.on("close", (event) => {
    event.preventDefault();
    if (asking) return;
    asking = true;
    void mayClose()
      .then((may) => may && window?.destroy())
      .finally(() => (asking = false));
  });
  window.on("closed", () => (window = undefined));
  void window.loadURL(`${DEV ?? ORIGIN}${start}`);
}

function readArguments() {
  const { values } = parseArgs({
    args: process.argv.slice(app.isPackaged ? 1 : 2),
    options: { config: { type: "string", short: "c" }, base: { type: "string" } },
    // Chromium has switches of its own.
    strict: false,
  });
  const text = (value: unknown) => (typeof value === "string" ? value : undefined);
  return { config: text(values.config), base: text(values.base) };
}

void app.whenReady().then(async () => {
  protocol.handle("app", serve);
  const { started, watcher } = readSettings();
  control = new WatcherControl(path.join(app.getPath("userData"), "logs"), started, watcher, async (items) =>
    changeSettings({ started: items }),
  );
  handleMonitor();

  const { config, base } = readArguments();
  if (config) await open(config, base && path.resolve(base));
  createWindow("/monitor/");
});

app.on("window-all-closed", () => app.quit());
