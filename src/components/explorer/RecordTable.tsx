"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef, useState } from "react";
import { HiChevronRight } from "react-icons/hi";
import { writeSort } from "@/hooks/use-url-state";
import { useI18n } from "@/i18n";
import type { Ask } from "@/lib/results/protocol";
import type { Column, Row, Selection } from "@/lib/results/store";
import { nextSort, type Sort } from "@/lib/sort";
import { SortHeader } from "../SortHeader";
import { PAGE, Pager } from "./Pager";
import { RecordDrawer } from "./RecordDrawer";
import { StatusDots } from "./StatusDots";
import { TaxonName } from "./TaxonName";

const CHUNK = 100;

const COLUMNS =
  "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_3rem_1.25rem] gap-x-3 px-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_5rem_5rem_5rem_5rem_1.25rem]";

interface Props {
  ask: Ask;
  selection: Selection;
  total: number;
  sort?: Sort<Column>;
}

/** Give it a `key` of its selection: a new selection starts a new table. */
export function RecordTable({ onSort, ...props }: Props & { onSort: (sort: Sort<Column> | undefined) => void }) {
  const { t } = useI18n();
  const { sort } = props;

  const head = (column: Column, descendingFirst: boolean, right = false) => (
    <span className={right ? "hidden text-right md:block" : "min-w-0"}>
      <SortHeader
        label={t(`columns.${column}`)}
        descending={sort?.column === column ? sort.descending : undefined}
        right={right}
        onClick={() => onSort(nextSort(sort, column, descendingFirst))}
      />
    </span>
  );

  return (
    <div className="panel flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className={`${COLUMNS} muted border-b border-gray-200 py-2 text-xs dark:border-gray-700`}>
        {head("query", false)}
        {head("taxon", false)}
        {head("result", true)}
        {head("clade", false, true)}
        {head("coverage", true, true)}
        {head("evidence", true, true)}
        <span />
      </div>
      {/* Another order starts at its first row; the head stays, with the focus. */}
      <Rows key={writeSort(sort) ?? ""} {...props} />
    </div>
  );
}

function Rows({ ask, selection, total, sort }: Props) {
  const { t, number, percent } = useI18n();
  const [page, setPage] = useState(0);
  const [chunks, setChunks] = useState<ReadonlyMap<number, Row[]>>(new Map());
  const [opened, setOpened] = useState<Row>();
  const [tip, setTip] = useState<{ text: string; left: number; top: number }>();
  const asked = useRef(new Set<number>());
  const box = useRef<HTMLDivElement>(null);

  const start = page * PAGE;
  const count = Math.min(PAGE, total - start);

  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => box.current,
    estimateSize: () => 41,
    getItemKey: (index) => start + index,
    overscan: 10,
  });
  const items = virtualizer.getVirtualItems();

  const first = items.length > 0 ? Math.floor((start + items[0].index) / CHUNK) : 0;
  const last = items.length > 0 ? Math.floor((start + items[items.length - 1].index) / CHUNK) : -1;

  useEffect(() => {
    for (let chunk = first; chunk <= last; chunk += 1) {
      if (asked.current.has(chunk)) continue;
      asked.current.add(chunk);
      void ask("rows", selection, chunk * CHUNK, (chunk + 1) * CHUNK, sort).then(({ rows }) =>
        setChunks((known) => new Map(known).set(chunk, rows)),
      );
    }
    // The order is part of the key of this component.
  }, [ask, selection, first, last]);

  const turn = (to: number) => {
    setPage(to);
    box.current?.scrollTo({ top: 0 });
  };

  return (
    <>
      <div ref={box} data-testid="records" className="min-h-0 flex-1 overflow-auto" onScroll={() => setTip(undefined)}>
        <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
          {items.map((item) => {
            const at = start + item.index;
            const row = chunks.get(Math.floor(at / CHUNK))?.[at % CHUNK];
            return (
              <div
                key={item.key}
                className="absolute inset-x-0 top-0 border-b border-gray-100 dark:border-gray-800"
                style={{ transform: `translateY(${item.start}px)` }}
              >
                <button
                  type="button"
                  disabled={!row}
                  aria-haspopup="dialog"
                  aria-label={row && t("details.open", { query: row.query })}
                  aria-description={row && t(`reasons.${row.reason}.label`)}
                  onClick={() => setOpened(row)}
                  className={`${COLUMNS} h-10 w-full cursor-pointer items-center text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800 ${
                    row && row === opened ? "bg-gray-100 dark:bg-gray-700" : ""
                  }`}
                >
                  {row && (
                    <>
                      <span className="truncate" title={row.query}>
                        {row.query}
                      </span>
                      <span className="truncate">
                        <TaxonName taxon={row.taxon} />
                      </span>
                      <span
                        className="flex h-full items-center"
                        onPointerEnter={(event) => {
                          if (event.pointerType === "touch") return;
                          const { left, top, height } = event.currentTarget.getBoundingClientRect();
                          setTip({ text: t(`reasons.${row.reason}.label`), left, top: top + height / 2 });
                        }}
                        onPointerLeave={() => setTip(undefined)}
                      >
                        <StatusDots status={row.status} />
                      </span>
                      <span className="hidden text-right tabular-nums md:block">{row.clade}</span>
                      <span className="hidden text-right tabular-nums md:block">
                        {row.scores && percent(row.scores.coverage)}
                      </span>
                      <span className="hidden text-right tabular-nums md:block">
                        {row.scores && number(row.scores.evidence)}
                      </span>
                      <HiChevronRight aria-hidden className="h-4 w-4 text-gray-500" />
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <Pager page={page} total={total} onTurn={turn} />
      {tip && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-30 -translate-x-full -translate-y-1/2 rounded-md bg-gray-800 px-2.5 py-1 text-xs whitespace-nowrap text-white shadow-lg dark:bg-gray-100 dark:text-gray-900"
          style={{ left: tip.left - 8, top: tip.top }}
        >
          {tip.text}
        </div>
      )}
      {opened && <RecordDrawer row={opened} onClosed={() => setOpened(undefined)} />}
    </>
  );
}
