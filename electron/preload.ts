import { contextBridge, ipcRenderer } from "electron";
import type { DesktopBridge, MonitorView } from "../src/lib/detect/types";

/** Given by main.ts as an argument of the page, so that it is known at once. */
const LANGUAGES = "--languages=";
const languages = process.argv.find((argument) => argument.startsWith(LANGUAGES))?.slice(LANGUAGES.length) ?? "";

const bridge: DesktopBridge = {
  languages: languages.split(","),
  setLanguage: (locale) => ipcRenderer.send("app:language", locale),
  current: () => ipcRenderer.invoke("monitor:current"),
  recent: () => ipcRenderer.invoke("monitor:recent"),
  choose: () => ipcRenderer.invoke("monitor:choose"),
  open: (path) => ipcRenderer.invoke("monitor:open", path),
  chooseBase: () => ipcRenderer.invoke("monitor:choose-base"),
  close: () => ipcRenderer.invoke("monitor:close"),
  startWatcher: () => ipcRenderer.invoke("monitor:start-watcher"),
  stopWatcher: () => ipcRenderer.invoke("monitor:stop-watcher"),
  restartWatcher: () => ipcRenderer.invoke("monitor:restart-watcher"),
  chooseWatcher: () => ipcRenderer.invoke("monitor:choose-watcher"),
  onSnapshot: (listener) => {
    const handler = (_event: unknown, snapshot: MonitorView) => listener(snapshot);
    ipcRenderer.on("monitor:snapshot", handler);
    return () => ipcRenderer.off("monitor:snapshot", handler);
  },
};

contextBridge.exposeInMainWorld("classeq", bridge);
