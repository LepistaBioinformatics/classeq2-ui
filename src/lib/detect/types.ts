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

export type OpenResult = { ok: true; snapshot: MonitorSnapshot } | { ok: false; error: string };

/** The functions that the preload script gives to the page. */
export interface DesktopBridge {
  current: () => Promise<OpenResult | null>;
  recent: () => Promise<string[]>;
  choose: () => Promise<OpenResult | null>;
  open: (path: string) => Promise<OpenResult>;
  /** Asks for the directory from which the watcher was started. */
  chooseBase: () => Promise<OpenResult | null>;
  close: () => Promise<void>;
  onSnapshot: (listener: (snapshot: MonitorSnapshot) => void) => () => void;
}

declare global {
  interface Window {
    classeq?: DesktopBridge;
  }
}
