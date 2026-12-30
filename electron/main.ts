import { app, BrowserWindow, dialog, ipcMain, net, Notification, protocol, shell } from "electron";
import { readFileSync } from "node:fs";
import { stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import type { NoticeView, OpenResult } from "../src/lib/detect/types";
import { Follower, readConfig } from "./detect";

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
}

const settingsPath = () => path.join(app.getPath("userData"), "settings.json");

function readSettings(): Settings {
  try {
    const { recent } = JSON.parse(readFileSync(settingsPath(), "utf8")) as Settings;
    return { recent: Array.isArray(recent) ? recent.filter((item) => typeof item?.path === "string") : [] };
  } catch {
    // The first start, or a file that is not ours to repair.
    return { recent: [] };
  }
}

let window: BrowserWindow | undefined;
let follower: Follower | undefined;
let timer: NodeJS.Timeout | undefined;
/** The answer to the last request to open, so that a page that loads later sees it. */
let lastOpen: OpenResult | null = null;

function notify(notice: NoticeView) {
  if (!Notification.isSupported()) return;
  const notification = new Notification({
    title: `Target found: ${notice.target}`,
    body: `${notice.reads} reads on ${notice.database}, at the file ${notice.file}`,
  });
  notification.on("click", () => {
    window?.show();
    window?.focus();
  });
  notification.show();
}

async function tick(current: Follower) {
  const { changed, raised } = await current.poll();
  if (follower !== current) return;

  if (changed) {
    lastOpen = { ok: true, snapshot: current.snapshot };
    window?.webContents.send("monitor:snapshot", current.snapshot);
  }
  raised.forEach(notify);
  timer = setTimeout(() => void tick(current), POLL_MS);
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
    lastOpen = { ok: true, snapshot: next.snapshot };

    const settings: Settings = {
      recent: [{ path: config, base }, ...recent.filter((item) => item.path !== config)].slice(0, RECENT_MAX),
    };
    await writeFile(settingsPath(), JSON.stringify(settings, null, 2));
  } catch (error) {
    const failure: OpenResult = { ok: false, error: (error as Error).message };
    if (!follower) lastOpen = failure;
    return failure;
  }

  return lastOpen;
}

function handleMonitor() {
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
      title: "Open a configuration of cls-watcher detect",
      properties: ["openFile"],
      filters: [
        { name: "YAML", extensions: ["yaml", "yml"] },
        { name: "All files", extensions: ["*"] },
      ],
    });
    return canceled ? null : open(filePaths[0]);
  });
  ipcMain.handle("monitor:choose-base", async () => {
    if (!follower) return null;
    const { config } = follower;
    const { canceled, filePaths } = await dialog.showOpenDialog(window!, {
      title: "Directory in which cls-watcher was started",
      defaultPath: config.base,
      properties: ["openDirectory"],
    });
    return canceled ? null : open(config.path, filePaths[0]);
  });
  ipcMain.handle("monitor:close", stop);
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
    minWidth: 720,
    minHeight: 480,
    title: "classeq2 UI",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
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
  handleMonitor();

  const { config, base } = readArguments();
  if (config) await open(config, base && path.resolve(base));
  createWindow("/monitor/");
});

app.on("window-all-closed", () => app.quit());
