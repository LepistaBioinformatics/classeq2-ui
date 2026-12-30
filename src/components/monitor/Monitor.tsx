"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { HiArrowDown, HiArrowUp, HiCheckCircle, HiPlay, HiRefresh, HiSearch, HiStop } from "react-icons/hi";
import type { IconType } from "react-icons";
import { useI18n } from "@/i18n";
import { NAMES, nextSort, type Sort } from "@/lib/sort";
import { SortHeader } from "../SortHeader";
import { TargetChart } from "./TargetChart";
import type {
  CladeView,
  DesktopBridge,
  FileView,
  MonitorView,
  OpenResult,
  TargetView,
  WatcherState,
} from "@/lib/detect/types";

const RELEASES = "https://github.com/LepistaBioinformatics/classeq2-ui/releases";
const COMMAND = <code className="text-[0.9em]">cls-watcher detect</code>;

export function Monitor() {
  // Undefined until the page runs: the exported page is the same for both targets.
  const [bridge, setBridge] = useState<DesktopBridge | null>();
  useEffect(() => setBridge(window.classeq ?? null), []);

  if (bridge === undefined) return null;
  return bridge ? <Desktop bridge={bridge} /> : <WebOnly />;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex-1 overflow-auto px-4">
      <section className="panel mx-auto my-10 flex w-full max-w-lg flex-col items-start gap-5 p-8 sm:my-20">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {children}
      </section>
    </div>
  );
}

function WebOnly() {
  const { t, rich } = useI18n();
  return (
    <Card title={t("monitor.webOnly.title")}>
      <p className="muted text-sm">{rich("monitor.webOnly.text", { command: COMMAND })}</p>
      <a href={RELEASES} target="_blank" rel="noreferrer" className="button">
        {t("monitor.webOnly.action")}
      </a>
    </Card>
  );
}

function Desktop({ bridge }: { bridge: DesktopBridge }) {
  const { t, rich } = useI18n();
  const [snapshot, setSnapshot] = useState<MonitorView>();
  const [error, setError] = useState<string>();
  const [recent, setRecent] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  const take = (result: OpenResult | null) => {
    if (!result) return;
    setError(result.ok ? undefined : result.error);
    if (result.ok) setSnapshot(result.snapshot);
  };

  useEffect(() => {
    const stop = bridge.onSnapshot(setSnapshot);
    void Promise.all([bridge.current(), bridge.recent()]).then(([current, paths]) => {
      take(current);
      setRecent(paths);
      setReady(true);
    });
    return stop;
  }, [bridge]);

  const close = async () => {
    await bridge.close();
    setSnapshot(undefined);
    setRecent(await bridge.recent());
  };

  if (!ready) return null;
  const alert = error && (
    <p role="alert" className="text-sm wrap-anywhere text-red-700 dark:text-red-400">
      {error}
    </p>
  );

  if (!snapshot) {
    return (
      <Card title={t("monitor.open.title")}>
        <p className="muted text-sm">{rich("monitor.open.text", { command: COMMAND })}</p>
        {alert}
        <button type="button" className="button" onClick={async () => take(await bridge.choose())}>
          {t("monitor.open.action")}
        </button>
        {recent.length > 0 && (
          <div className="w-full text-sm">
            <h2 className="muted mb-1 text-xs">{t("monitor.open.recent")}</h2>
            <ul>
              {recent.map((path) => (
                <li key={path}>
                  <button
                    type="button"
                    title={path}
                    className="button-quiet w-full truncate text-left"
                    onClick={async () => take(await bridge.open(path))}
                  >
                    {path}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    );
  }

  return (
    <Dashboard
      view={snapshot}
      bridge={bridge}
      alert={alert}
      take={take}
      onClose={close}
    />
  );
}

interface DashboardProps {
  view: MonitorView;
  bridge: DesktopBridge;
  alert: ReactNode;
  take: (result: OpenResult | null) => void;
  onClose: () => void;
}

function Dashboard({ view, bridge, alert, take, onClose }: DashboardProps) {
  const { t, number, dateTime } = useI18n();
  const { config, phase, problem, targets, notices, files, clades, watcher } = view;
  const several = config.databases.length > 1;
  const scroller = useRef<HTMLDivElement>(null);
  const allFiles = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const charts = useRef<HTMLDivElement>(null);
  const drawn = targets.flatMap((target) => (target.history ? [{ ...target, history: target.history }] : []));
  const [away, setAway] = useState(false);
  const below = (label: string, place: RefObject<HTMLDivElement | null>) => (
    <button
      type="button"
      className="button-quiet"
      onClick={() => place.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
    >
      <HiArrowDown aria-hidden className="h-4 w-4" />
      {label}
    </button>
  );
  // Found first; each part keeps the order of the configuration, so that the cards do not move with each file.
  const ordered = [...targets.filter(({ notice }) => notice), ...targets.filter(({ notice }) => !notice)];

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scroller}
        data-testid="monitor"
        className="h-full overflow-auto px-4 sm:px-6"
        onScroll={({ currentTarget }) => setAway(currentTarget.scrollTop > 100)}
      >
        {/* All that is watched, in the height of the window. */}
        <div className="flex h-full min-h-[31rem] flex-col gap-3 pb-2" data-testid="overview">
          <Status view={view} bridge={bridge} take={take} onClose={onClose} />
          {alert}
          {problem && (
            <p role="alert" className="text-sm wrap-anywhere text-red-700 dark:text-red-400">
              {t("monitor.problem", { problem })}
            </p>
          )}
          {phase !== "following" && (
            <p role="status" className="muted text-sm wrap-anywhere">
              {t(`monitor.${phase}`, { output: config.output })}
            </p>
          )}

          {/* The boxes keep their places, whatever they hold, and scroll inside. */}
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_17rem] grid-rows-[minmax(11.25rem,1fr)_minmax(0,2fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
            <Section fill title={t("monitor.targets")} empty={targets.length === 0 && t("monitor.noTargets")}>
              <ul className="panel flex min-h-0 flex-1 gap-2 overflow-auto p-2" data-testid="targets">
                {ordered.map((target) => (
                  <Target key={targets.indexOf(target)} target={target} showDatabase={several} />
                ))}
              </ul>
            </Section>
            <Section fill title={t("monitor.notices")} empty={notices.length === 0 && t("monitor.noNotices")}>
              <ol className="panel min-h-0 flex-1 divide-y divide-gray-100 overflow-auto dark:divide-gray-800" data-testid="notices">
                {[...notices].reverse().map((notice, index) => (
                  <li key={index} className="px-3 py-2 text-sm">
                    <p className="font-medium wrap-anywhere">
                      {t("monitor.notice", { target: notice.target, reads: notice.reads, file: notice.file })}
                    </p>
                    <p className="muted text-xs">
                      <time dateTime={notice.time}>{dateTime(notice.time)}</time>
                      {several && `, ${notice.database}`}
                    </p>
                  </li>
                ))}
              </ol>
            </Section>
            <Section fill title={t("monitor.clades")} empty={clades.length === 0 && t("monitor.noClades")}>
              <Clades clades={clades} several={several} />
            </Section>
            <Section fill title={t("monitor.latestFiles")} empty={files.length === 0 && t("monitor.noFiles")}>
              <LatestFiles files={files} databases={config.databases.map(({ name }) => name)} />
            </Section>
          </div>
          <nav aria-label={t("monitor.below")} className="flex justify-center gap-2">
            {drawn.length > 0 && below(t("monitor.charts"), charts)}
            {below(t("monitor.files"), allFiles)}
            {below(t("monitor.watcher.log"), log)}
          </nav>
        </div>

        <div className="flex flex-col gap-6 border-t border-gray-200 py-6 dark:border-gray-700">
          {drawn.length > 0 && (
            <div ref={charts}>
              <Section title={t("monitor.charts")} empty={false}>
                <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" data-testid="target-charts">
                  {drawn.map((target, index) => (
                    <li key={index} className="panel p-4">
                      <h3 className="mb-3 flex items-baseline gap-2 text-sm font-medium">
                        <span className="truncate">{target.label}</span>
                        {several && <span className="muted text-xs font-normal">{target.database}</span>}
                        <span className="ml-auto text-lg font-semibold tabular-nums">{number(target.reads ?? 0)}</span>
                      </h3>
                      <TargetChart target={target} className="mr-1 h-32" />
                      <p className="muted mt-2 flex justify-between gap-4 text-xs">
                        <span className="truncate">{target.history[0].file}</span>
                        <span className="truncate">{target.history[target.history.length - 1].file}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              </Section>
            </div>
          )}
          <div ref={allFiles}>
            <Section title={t("monitor.files")} empty={files.length === 0 && t("monitor.noFiles")}>
              <Files files={files} databases={config.databases.map(({ name }) => name)} />
            </Section>
          </div>
          <div ref={log}>
            <Section title={t("monitor.watcher.log")} empty={watcher.log.length === 0 && t("monitor.watcher.noLog")}>
              <pre className="panel max-h-96 overflow-auto p-4 text-xs whitespace-pre-wrap" data-testid="log">
                {watcher.log.join("\n")}
              </pre>
            </Section>
          </div>
        </div>
      </div>

      {away && (
        <button
          type="button"
          aria-label={t("monitor.top")}
          title={t("monitor.top")}
          onClick={() => scroller.current?.scrollTo({ top: 0, behavior: "smooth" })}
          className="button absolute right-8 bottom-6 h-11 w-11 rounded-full p-0 shadow-lg"
        >
          <HiArrowUp aria-hidden className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}

const STATE_COLOURS: Record<WatcherState, string> = {
  running: "var(--found)",
  stopping: "var(--series-4)",
  stopped: "var(--series-other)",
  failed: "var(--series-8)",
  missing: "var(--series-8)",
};

function Status({ view, bridge, take, onClose }: Pick<DashboardProps, "view" | "bridge" | "take" | "onClose">) {
  const { t, rich, number, dateTime } = useI18n();
  const { config, files, watcher } = view;
  const [busy, setBusy] = useState(false);
  const errors = files.filter(({ error }) => error).length;
  const lastFile = files.at(-1);

  const ask = async (request: () => Promise<OpenResult | null>) => {
    setBusy(true);
    try {
      take(await request());
    } finally {
      setBusy(false);
    }
  };

  const stopped = watcher.state === "stopped" || watcher.state === "failed";
  const mine = watcher.state === "running" && watcher.own;
  const elsewhere = watcher.state === "running" && !watcher.own;
  const control = (label: string, Icon: IconType, enabled: boolean, request: () => Promise<OpenResult | null>) => (
    <button
      type="button"
      className="button px-3 py-1.5"
      disabled={busy || !enabled}
      title={elsewhere ? t("monitor.watcher.elsewhere") : undefined}
      onClick={() => ask(request)}
    >
      <Icon aria-hidden className="h-4 w-4" />
      {label}
    </button>
  );
  const total = (label: string, value: string, alarm = false) => (
    <div className="panel flex flex-1 flex-col justify-center px-4 py-2">
      <dt className="muted text-xs whitespace-nowrap">{label}</dt>
      <dd
        className={`text-xl font-semibold whitespace-nowrap tabular-nums ${alarm ? "text-red-700 dark:text-red-400" : ""}`}
      >
        {value}
      </dd>
    </div>
  );

  return (
    <header className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">
        <section className="panel flex min-w-64 flex-[2] items-center gap-3 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold" title={config.path}>
              {config.path}
            </h1>
            <p className="muted text-xs wrap-anywhere">
              {t("monitor.watched", { pattern: config.pattern, directory: config.directory })}
            </p>
            {config.hasRelativePaths && (
              <p className="muted text-xs wrap-anywhere">
                {t("monitor.relative", { base: config.base })}{" "}
                <button
                  type="button"
                  className="cursor-pointer underline underline-offset-2"
                  onClick={() => ask(bridge.chooseBase)}
                >
                  {t("monitor.changeBase")}
                </button>
              </p>
            )}
          </div>
          <button type="button" className="button-quiet" onClick={onClose}>
            {t("monitor.close")}
          </button>
        </section>

        <section className="panel flex flex-col justify-center xl:order-last gap-2 px-4 py-2.5" data-testid="watcher">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <span
              aria-hidden
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${watcher.state === "running" ? "motion-safe:animate-pulse" : ""}`}
              style={{ background: STATE_COLOURS[watcher.state] }}
            />
            {t(`monitor.watcher.${watcher.state}`)}
            {elsewhere && <span className="muted text-xs font-normal">{t("monitor.watcher.outside")}</span>}
          </h2>
          <div className="flex gap-2">
            {control(t("monitor.watcher.start"), HiPlay, stopped && watcher.program !== undefined, bridge.startWatcher)}
            {control(t("monitor.watcher.stop"), HiStop, mine, bridge.stopWatcher)}
            {control(t("monitor.watcher.restart"), HiRefresh, mine, bridge.restartWatcher)}
            {watcher.state === "missing" &&
              control(t("monitor.watcher.choose"), HiSearch, true, bridge.chooseWatcher)}
          </div>
        </section>

        <dl className="flex basis-full gap-3 xl:flex-[3]" data-testid="totals">
          {total(t("monitor.totals.files"), number(files.length))}
          {total(t("monitor.totals.reads"), number(files.reduce((sum, { reads }) => sum + reads, 0)))}
          {total(t("monitor.totals.errors"), number(errors), errors > 0)}
          {total(t("monitor.totals.last"), lastFile ? dateTime(lastFile.finished) : t("monitor.totals.none"))}
        </dl>
      </div>

      {watcher.state === "missing" && (
        <p role="alert" className="text-sm">
          {rich("monitor.watcher.missingHelp", {
            command: <code className="text-[0.9em]">cargo install classeq-watcher</code>,
          })}
        </p>
      )}
      {watcher.outdated && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {t("monitor.watcher.outdated", { version: watcher.version ?? "" })}
        </p>
      )}
      {watcher.state === "failed" && (
        <pre role="alert" className="max-h-24 overflow-auto text-xs whitespace-pre-wrap text-red-700 dark:text-red-400">
          {watcher.error}
        </pre>
      )}
    </header>
  );
}

interface SectionProps {
  title: string;
  empty: string | false;
  /** Takes the height of its place, also when it is empty. */
  fill?: boolean;
  children: ReactNode;
}

function Section({ title, empty, fill = false, children }: SectionProps) {
  return (
    <section className="flex min-h-0 flex-col">
      <h2 className="mb-1.5 text-sm font-semibold">{title}</h2>
      {empty ? <p className={`muted text-sm ${fill ? "panel flex-1 px-3 py-2" : ""}`}>{empty}</p> : children}
    </section>
  );
}

function Target({ target, showDatabase }: { target: TargetView; showDatabase: boolean }) {
  const { t, rich, number, dateTime } = useI18n();
  const { label, rank, database, reads, minReads, notice, history } = target;
  const about = [rank, showDatabase && database].filter(Boolean).join(", ");

  return (
    <li
      className="flex min-h-max w-64 shrink-0 flex-col justify-center gap-1.5 rounded-lg bg-canvas px-4 py-2.5 tall:w-80 tall:gap-3 dark:bg-canvas-dark"
      data-testid="target"
    >
      <h3 className="shrink-0 truncate text-sm font-medium tall:text-lg" title={label}>
        {label}
        {about && <span className="muted ml-2 text-xs font-normal">{about}</span>}
      </h3>
      {reads === undefined ? (
        <p className="muted text-sm">{t("monitor.unknownReads")}</p>
      ) : (
        <>
          <p className="muted text-sm tabular-nums">
            {rich("monitor.reads", {
              reads: <strong className="text-3xl font-bold text-ink tall:text-5xl dark:text-white">{number(reads)}</strong>,
              minReads: number(minReads),
            })}
          </p>
          <span aria-hidden className="h-2 shrink-0 overflow-hidden rounded-[3px] bg-gray-100 tall:h-3 dark:bg-gray-700">
            <span
              className="block h-full"
              style={{
                width: `${Math.min(1, reads / Math.max(1, minReads)) * 100}%`,
                background: notice ? "var(--found)" : "var(--series-other)",
              }}
            />
          </span>
        </>
      )}
      {notice ? (
        <p className="flex items-center gap-1 text-xs font-medium" style={{ color: "var(--found)" }}>
          <HiCheckCircle aria-hidden className="h-4 w-4 shrink-0" />
          {t("monitor.found", { when: dateTime(notice) })}
        </p>
      ) : (
        <p className="muted text-xs">{t("monitor.notFound")}</p>
      )}
      {history && (
        <TargetChart target={{ ...target, history }} className="mt-1 mr-1 hidden min-h-12 flex-1 tall:block" />
      )}
    </li>
  );
}

const LATEST = 30;

/** The last files, those with an error marked. The whole list is below. */
function LatestFiles({ files, databases }: { files: FileView[]; databases: string[] }) {
  const { t, dateTime } = useI18n();
  return (
    <ol className="panel min-h-0 flex-1 divide-y divide-gray-100 overflow-auto dark:divide-gray-800" data-testid="latest">
      {files
        .slice(-LATEST)
        .reverse()
        .map((file) => (
          <li key={file.name} className="px-3 py-2 text-sm">
            <p className="font-medium wrap-anywhere">{file.name}</p>
            {file.error ? (
              <p className="line-clamp-2 text-xs wrap-anywhere text-red-700 dark:text-red-400" title={file.error}>
                {file.error}
              </p>
            ) : (
              <p className="muted text-xs">
                {[
                  t("monitor.latestFile", { reads: file.reads }),
                  ...databases.map((database) =>
                    databases.length > 1
                      ? t("monitor.latestPlacedOn", { count: file.placed[database] ?? 0, database })
                      : t("monitor.latestPlaced", { count: file.placed[database] ?? 0 }),
                  ),
                  dateTime(file.finished),
                ].join(", ")}
              </p>
            )}
          </li>
        ))}
    </ol>
  );
}

function Clades({ clades, several }: { clades: CladeView[]; several: boolean }) {
  const { t } = useI18n();
  return (
    <Table
      testId="clades"
      className="min-h-0 flex-1"
      head={[
        t("monitor.name"),
        t("monitor.rank"),
        ...(several ? [t("monitor.database")] : []),
        t("monitor.firstFile"),
        t("monitor.inFiles"),
        t("monitor.fileReads"),
      ]}
      numbers={2}
      rows={[...clades]
        .sort((a, b) => b.reads - a.reads)
        .map((clade) => {
          const others = [
            clade.rank,
            ...(several ? [clade.database] : []),
            clade.firstFile,
            clade.files,
            clade.reads,
          ];
          return {
            key: `${clade.database}/${clade.clade}`,
            values: [clade.name, ...others],
            cells: [
              <>
                {clade.name}
                {clade.target && (
                  <span className="ml-2 rounded bg-brand-100 px-1.5 py-0.5 text-xs text-brand-900">
                    {t("monitor.target")}
                  </span>
                )}
              </>,
              ...others,
            ],
          };
        })}
    />
  );
}

function Files({ files, databases }: { files: FileView[]; databases: string[] }) {
  const { t, number, dateTime } = useI18n();

  const placed = (file: FileView, database: string) => {
    const count = file.placed[database] ?? 0;
    if (file.error || count === 0) return count;
    const address = `app://classeq/placed?${new URLSearchParams({ file: file.name, database })}`;
    return (
      <Link
        href={{ pathname: "/", query: { p: address, refused: file.reads - count } }}
        aria-label={t("monitor.openPlaced", { count, database, file: file.name })}
        className="text-brand-600 underline underline-offset-2 dark:text-brand-300"
      >
        {number(count)}
      </Link>
    );
  };

  return (
    <Table
      testId="files"
      head={[
        t("monitor.fileName"),
        t("monitor.finished"),
        t("monitor.seconds"),
        t("monitor.fileReads"),
        ...databases.map((database) => t("monitor.placedOn", { database })),
      ]}
      numbers={2 + databases.length}
      rows={[...files].reverse().map((file) => ({
        key: file.name,
        values: [
          file.name,
          Date.parse(file.finished),
          file.seconds,
          file.reads,
          ...databases.map((database) => file.placed[database] ?? 0),
        ],
        cells: [
          <>
            {file.name}
            {file.error && <span className="block text-xs text-red-700 dark:text-red-400">{file.error}</span>}
          </>,
          <span className="whitespace-nowrap">{dateTime(file.finished)}</span>,
          number(file.seconds, { maximumFractionDigits: 2 }),
          file.reads,
          ...databases.map((database) => placed(file, database)),
        ],
      }))}
    />
  );
}

interface TableProps {
  testId: string;
  className?: string;
  head: string[];
  /** How many of the last columns hold numbers. */
  numbers: number;
  /** `values` sort the table when the user clicks on a head. */
  rows: { key: string; cells: ReactNode[]; values: (string | number)[] }[];
}

/** Rows drawn at once; a run of many days has thousands of files. */
const ROWS = 200;

function Table({ testId, className = "max-h-96", head, numbers, rows }: TableProps) {
  const { t, number } = useI18n();
  const [limit, setLimit] = useState(ROWS);
  const [sort, setSort] = useState<Sort<number>>();
  const align = (index: number) => (index >= head.length - numbers ? "text-right tabular-nums" : "text-left");

  const sorted = sort
    ? rows.toSorted((one, other) => {
        const [a, b] = [one.values[sort.column], other.values[sort.column]];
        const order = typeof a === "number" && typeof b === "number" ? a - b : NAMES.compare(String(a), String(b));
        return sort.descending ? -order : order;
      })
    : rows;

  return (
    <div className={`panel overflow-auto ${className}`} data-testid={testId}>
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-surface dark:bg-surface-dark">
          <tr>
            {head.map((label, index) => (
              <th
                key={index}
                scope="col"
                aria-sort={sort?.column === index ? (sort.descending ? "descending" : "ascending") : undefined}
                className={`muted px-4 py-2 text-xs font-normal ${align(index)}`}
              >
                <SortHeader
                  label={label}
                  descending={sort?.column === index ? sort.descending : undefined}
                  right={index >= head.length - numbers}
                  onClick={() => setSort(nextSort(sort, index, typeof rows[0].values[index] === "number"))}
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, limit).map(({ key, cells }) => (
            <tr key={key} className="border-t border-gray-100 dark:border-gray-800">
              {cells.map((cell, index) => (
                <td key={index} className={`px-4 py-2 align-top wrap-anywhere ${align(index)}`}>
                  {typeof cell === "number" ? number(cell) : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > limit && (
        <button type="button" className="button-quiet m-2" onClick={() => setLimit(limit + ROWS)}>
          {t("monitor.more", { count: Math.min(ROWS, rows.length - limit) })}
        </button>
      )}
    </div>
  );
}
