"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { HiCheckCircle } from "react-icons/hi";
import { useI18n } from "@/i18n";
import { NAMES, nextSort, type Sort } from "@/lib/sort";
import { SortHeader } from "../SortHeader";
import type { DesktopBridge, FileView, MonitorSnapshot, OpenResult, TargetView } from "@/lib/detect/types";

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
  const [snapshot, setSnapshot] = useState<MonitorSnapshot>();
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
      snapshot={snapshot}
      alert={alert}
      onChangeBase={async () => take(await bridge.chooseBase())}
      onClose={close}
    />
  );
}

interface DashboardProps {
  snapshot: MonitorSnapshot;
  alert: ReactNode;
  onChangeBase: () => void;
  onClose: () => void;
}

function Dashboard({ snapshot, alert, onChangeBase, onClose }: DashboardProps) {
  const { t, dateTime } = useI18n();
  const { config, phase, problem, targets, notices, files, clades } = snapshot;
  const lastFile = files.at(-1);
  const several = config.databases.length > 1;

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 pb-10">
        <header className="flex flex-wrap items-start gap-x-6 gap-y-2">
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-semibold" title={config.path}>
              {config.path}
            </h1>
            <p className="muted text-sm wrap-anywhere">
              {t("monitor.watched", { pattern: config.pattern, directory: config.directory })}
            </p>
            {config.hasRelativePaths && (
              <p className="muted text-sm wrap-anywhere">
                {t("monitor.relative", { base: config.base })}{" "}
                <button type="button" className="cursor-pointer underline underline-offset-2" onClick={onChangeBase}>
                  {t("monitor.changeBase")}
                </button>
              </p>
            )}
          </div>
          <div className="flex items-center gap-4 text-sm">
            {lastFile && <span>{t("monitor.lastFile", { when: dateTime(lastFile.finished) })}</span>}
            <button type="button" className="button-quiet" onClick={onClose}>
              {t("monitor.close")}
            </button>
          </div>
        </header>

        {alert}
        {problem && (
          <p role="alert" className="text-sm wrap-anywhere text-red-700 dark:text-red-400">
            {t("monitor.problem", { problem })}
          </p>
        )}
        {phase !== "following" && (
          <p role="status" className="panel px-4 py-3 text-sm wrap-anywhere">
            {t(`monitor.${phase}`, { output: config.output })}
          </p>
        )}

        <Section title={t("monitor.targets")} empty={targets.length === 0 && t("monitor.noTargets")}>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {targets.map((target, index) => (
              <Target key={index} target={target} showDatabase={several} />
            ))}
          </ul>
        </Section>

        <Section title={t("monitor.notices")} empty={notices.length === 0 && t("monitor.noNotices")}>
          <ol className="panel divide-y divide-gray-100 dark:divide-gray-800" data-testid="notices">
            {[...notices].reverse().map((notice, index) => (
              <li key={index} className="flex flex-wrap items-baseline gap-x-4 px-4 py-2.5 text-sm">
                <time className="muted tabular-nums" dateTime={notice.time}>
                  {dateTime(notice.time)}
                </time>
                <span className="font-medium wrap-anywhere">
                  {t("monitor.notice", { target: notice.target, reads: notice.reads, file: notice.file })}
                </span>
                <span className="muted">
                  {t("monitor.noticeContext", {
                    database: notice.database,
                    files: notice.filesProcessed,
                    reads: notice.readsProcessed,
                  })}
                </span>
              </li>
            ))}
          </ol>
        </Section>

        <Section title={t("monitor.files")} empty={files.length === 0 && t("monitor.noFiles")}>
          <Files files={files} databases={config.databases.map(({ name }) => name)} />
        </Section>

        <Section title={t("monitor.clades")} empty={clades.length === 0 && t("monitor.noClades")}>
          <Table
            testId="clades"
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
              .map((clade) => ({
                key: `${clade.database}/${clade.clade}`,
                values: [
                  clade.name,
                  clade.rank,
                  ...(several ? [clade.database] : []),
                  clade.firstFile,
                  clade.files,
                  clade.reads,
                ],
                cells: [
                  <>
                    {clade.name}
                    {clade.target && (
                      <span className="ml-2 rounded bg-brand-100 px-1.5 py-0.5 text-xs text-brand-900">
                        {t("monitor.target")}
                      </span>
                    )}
                  </>,
                  clade.rank,
                  ...(several ? [clade.database] : []),
                  clade.firstFile,
                  clade.files,
                  clade.reads,
                ],
              }))}
          />
        </Section>
      </div>
    </div>
  );
}

function Section({ title, empty, children }: { title: string; empty: string | false; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 font-semibold">{title}</h2>
      {empty ? <p className="muted text-sm">{empty}</p> : children}
    </section>
  );
}

function Target({ target, showDatabase }: { target: TargetView; showDatabase: boolean }) {
  const { t, dateTime } = useI18n();
  const { label, rank, database, reads, minReads, notice } = target;

  return (
    <li className="panel flex flex-col gap-2 p-4" data-testid="target">
      <div>
        <h3 className="font-medium">{label}</h3>
        {(rank || showDatabase) && (
          <p className="muted text-xs">{[rank, showDatabase && database].filter(Boolean).join(", ")}</p>
        )}
      </div>
      {reads === undefined ? (
        <p className="muted text-sm">{t("monitor.unknownReads")}</p>
      ) : (
        <>
          <p className="text-sm tabular-nums">{t("monitor.reads", { reads, minReads })}</p>
          <span aria-hidden className="h-2 overflow-hidden rounded-[3px] bg-gray-100 dark:bg-gray-700">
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
        <p className="flex items-center gap-1.5 text-sm font-medium" style={{ color: "var(--found)" }}>
          <HiCheckCircle aria-hidden className="h-4 w-4 shrink-0" />
          {t("monitor.found", { when: dateTime(notice) })}
        </p>
      ) : (
        <p className="muted text-sm">{t("monitor.notFound")}</p>
      )}
    </li>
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
          dateTime(file.finished),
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
  head: string[];
  /** How many of the last columns hold numbers. */
  numbers: number;
  /** `values` sort the table when the user clicks on a head. */
  rows: { key: string; cells: ReactNode[]; values: (string | number)[] }[];
}

/** Rows drawn at once; a run of many days has thousands of files. */
const ROWS = 200;

function Table({ testId, head, numbers, rows }: TableProps) {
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
    <div className="panel max-h-96 overflow-auto" data-testid={testId}>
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
