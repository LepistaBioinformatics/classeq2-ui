"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { HiChevronLeft } from "react-icons/hi";
import { useUrlState } from "@/hooks/use-url-state";
import { useI18n } from "@/i18n";
import { LoadError, ResultClient } from "@/lib/results/client";
import type { LoadedReport, Source } from "@/lib/results/protocol";
import { Loader, type LoadStatus } from "./Loader";
import { ResultView } from "./ResultView";

const EXAMPLE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/examples/xan-gyrb.jsonl`;
const EXAMPLE_TREE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/examples/xan-gyrb.tree.json`;

interface Loaded {
  client: ResultClient;
  report: LoadedReport;
  name: string;
}

/** The result of a link must be on the web, or in the desktop application. */
function readAddress(path: string): string | undefined {
  try {
    const url = new URL(path, window.location.href);
    return ["http:", "https:", "app:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function nameOf(address: string): string {
  const url = new URL(address);
  return url.searchParams.get("file") ?? (decodeURIComponent(url.pathname.split("/").pop() ?? "") || address);
}

export function Explorer() {
  const { t } = useI18n();
  const [url, update] = useUrlState();
  const [status, setStatus] = useState<LoadStatus>({ phase: "idle" });
  const [loaded, setLoaded] = useState<Loaded>();
  const client = useRef<ResultClient>(undefined);
  const openedPath = useRef<string>(undefined);

  const discard = useCallback(() => {
    client.current?.dispose();
    client.current = undefined;
    setLoaded(undefined);
  }, []);

  const load = useCallback(
    async (source: Source, name: string) => {
      discard();
      const own = new ResultClient();
      client.current = own;
      setStatus({ phase: "reading", name, bytes: 0 });

      try {
        const report = await own.load(source, (bytes, total) => {
          if (client.current === own) setStatus({ phase: "reading", name, bytes, total });
        });
        if (client.current !== own) return;
        setLoaded({ client: own, report, name });
        setStatus({ phase: "idle" });
      } catch (error) {
        if (client.current !== own) return;
        discard();
        const failure = error instanceof LoadError ? error.failure : "unreachable";
        setStatus({ phase: "failed", name, failure });
      }
    },
    [discard],
  );

  useEffect(() => {
    if (url.path === openedPath.current) return;
    openedPath.current = url.path;
    if (url.path === undefined) return;

    const address = readAddress(url.path);
    if (address) void load({ kind: "url", url: address }, nameOf(address));
    else setStatus({ phase: "failed", name: url.path, failure: "address" });
  }, [url.path, load]);

  useEffect(
    () => () => {
      client.current?.dispose();
      openedPath.current = undefined;
    },
    [],
  );

  const reset = () => {
    discard();
    setStatus({ phase: "idle" });
    openedPath.current = undefined;
    update({
      view: "taxon",
      filter: "",
      group: undefined,
      separator: undefined,
      sort: undefined,
      path: undefined,
      tree: undefined,
      refused: undefined,
    });
  };

  if (!loaded) {
    return (
      <Loader
        status={status}
        onCancel={reset}
        onExample={() => update({ path: EXAMPLE, tree: EXAMPLE_TREE })}
        onFile={(file) => {
          openedPath.current = undefined;
          update({ path: undefined, tree: undefined, refused: undefined });
          void load({ kind: "file", file }, file.name);
        }}
      />
    );
  }

  const fromMonitor = url.refused !== undefined && window.classeq !== undefined;

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-3 px-4 pb-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h1 className="min-w-0 truncate font-semibold" title={loaded.name}>
          {loaded.name}
        </h1>
        {fromMonitor ? (
          <Link href="/monitor/" className="button-quiet ml-auto">
            <HiChevronLeft aria-hidden className="h-4 w-4" />
            {t("results.backToMonitor")}
          </Link>
        ) : (
          <button type="button" className="button-quiet ml-auto" onClick={reset}>
            {t("results.openAnother")}
          </button>
        )}
      </div>
      {loaded.report.skipped > 0 && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {t("results.skipped", { count: loaded.report.skipped, line: String(loaded.report.firstSkippedLine) })}
        </p>
      )}
      <ResultView
        ask={loaded.client.ask}
        openTree={loaded.client.openTree}
        treeAddress={url.tree && readAddress(url.tree)}
        name={loaded.name.replace(/(\.placed)?\.(jsonl?|ya?ml)$/i, "")}
        separators={loaded.report.separators}
        url={url}
        update={update}
      />
    </div>
  );
}
