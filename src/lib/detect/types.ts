/** What the desktop application tells the page about a `cls-watcher detect` run. */

export interface TargetView {
  database: string;
  label: string;
  rank?: string;
  minReads: number;
  /** Undefined when the files of the watcher do not tell it. */
  reads?: number;
  /** When the notice was raised. */
  notice?: string;
  /** The reads of the target after each of the last files; undefined when they could not be counted. */
  history?: TargetPoint[];
}

export interface TargetPoint {
  file: string;
  finished: string;
  /** Of this file. */
  added: number;
  /** Of all the files up to this one. */
  reads: number;
}

export interface NoticeView {
  time: string;
  database: string;
  target: string;
  reads: number;
  minReads: number;
  file: string;
  filesProcessed: number;
  readsProcessed: number;
}

export interface FileView {
  name: string;
  size: number;
  reads: number;
  seconds: number;
  finished: string;
  error?: string;
  placed: Record<string, number>;
}

export interface CladeView {
  database: string;
  clade: number;
  name: string;
  rank: string;
  taxid: string;
  reads: number;
  files: number;
  firstFile: string;
  target: boolean;
}

export interface MonitorConfig {
  path: string;
  /** The directory from which relative paths are resolved. */
  base: string;
  /** True when some path of the configuration is relative. */
  hasRelativePaths: boolean;
  directory: string;
  pattern: string;
  output: string;
  intervalInSeconds: number;
  threads: number;
  matchCoverage: string;
  databases: { name: string; database: string }[];
}

/** `waiting`: no file was processed yet. `unreachable`: the output directory is not there. */
export type MonitorPhase = "waiting" | "unreachable" | "following";

/** `missing`: the program was not found. `failed`: it ended by itself, with an error. */
export type WatcherState = "missing" | "stopped" | "running" | "stopping" | "failed";

export interface WatcherView {
  state: WatcherState;
  /** Started by this application, which may then stop it. */
  own: boolean;
  pid?: number;
  program?: string;
  version?: string;
  /** The version leaves out reads. */
  outdated: boolean;
  error?: string;
  /** The last lines of the log; empty when the watcher was started elsewhere. */
  log: string[];
}

export interface MonitorSnapshot {
  config: MonitorConfig;
  phase: MonitorPhase;
  /** A problem in reading the files of the watcher; the last good values stay. */
  problem?: string;
  targets: TargetView[];
  notices: NoticeView[];
  files: FileView[];
  clades: CladeView[];
}

export interface MonitorView extends MonitorSnapshot {
  watcher: WatcherView;
}

export type OpenResult = { ok: true; snapshot: MonitorView } | { ok: false; error: string };

/** The functions that the preload script gives to the page. */
export interface DesktopBridge {
  /** The languages of the computer, the preferred one first. */
  languages: string[];
  /** For the notifications and the dialogs. */
  setLanguage: (locale: string) => void;
  current: () => Promise<OpenResult | null>;
  recent: () => Promise<string[]>;
  choose: () => Promise<OpenResult | null>;
  open: (path: string) => Promise<OpenResult>;
  /** Asks for the directory from which the watcher was started. */
  chooseBase: () => Promise<OpenResult | null>;
  close: () => Promise<void>;
  /** Starts the watcher with the open configuration. */
  startWatcher: () => Promise<OpenResult | null>;
  /** Stops it, if it was started here. */
  stopWatcher: () => Promise<OpenResult | null>;
  /** Stops it and starts it with the configuration as it is now. */
  restartWatcher: () => Promise<OpenResult | null>;
  /** Asks where the program is. */
  chooseWatcher: () => Promise<OpenResult | null>;
  onSnapshot: (listener: (snapshot: MonitorView) => void) => () => void;
}

declare global {
  interface Window {
    classeq?: DesktopBridge;
  }
}
