import { contextBridge, ipcRenderer } from "electron";
import type { DesktopBridge, MonitorView } from "../src/lib/detect/types";

const bridge: DesktopBridge = {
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
