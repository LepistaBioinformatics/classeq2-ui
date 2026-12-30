"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef, useState } from "react";
import { HiChevronLeft, HiChevronRight } from "react-icons/hi";
import { useI18n } from "@/i18n";
import type { Ask } from "@/lib/results/protocol";
import type { Row, Selection } from "@/lib/results/store";
import { RecordDetails } from "./RecordDetails";
import { TaxonName } from "./TaxonName";

/** Browsers limit the height of an element, so a long list is cut in pages. */
const PAGE = 10_000;
const CHUNK = 100;

const COLUMNS =
  "grid grid-cols-[1.25rem_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 px-4 md:grid-cols-[1.25rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_5rem_5rem_5rem]";

/** Give it a `key` of its selection: a new selection starts a new table. */
export function RecordTable({ ask, selection, total }: { ask: Ask; selection: Selection; total: number }) {
  const { t, number, percent } = useI18n();
  const [page, setPage] = useState(0);
  const [chunks, setChunks] = useState<ReadonlyMap<number, Row[]>>(new Map());
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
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
      void ask("rows", selection, chunk * CHUNK, (chunk + 1) * CHUNK).then(({ rows }) =>
        setChunks((known) => new Map(known).set(chunk, rows))
      );
    }
  }, [ask, selection, first, last]);

  const turn = (to: number) => {
    setPage(to);
    box.current?.scrollTo({ top: 0 });
  };

  const toggle = (index: number) =>
    setOpened((known) => {
      const next = new Set(known);
      if (!next.delete(index)) next.add(index);
      return next;
    });

  return (
    <div className="panel flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className={`${COLUMNS} muted border-b border-gray-200 py-2 text-xs dark:border-gray-700`}>
        <span />
        <span>{t("columns.query")}</span>
        <span>{t("columns.taxon")}</span>
        <span className="hidden md:block">{t("columns.result")}</span>
        <span className="hidden text-right md:block">{t("columns.clade")}</span>
        <span className="hidden text-right md:block">{t("columns.coverage")}</span>
        <span className="hidden text-right md:block">{t("columns.evidence")}</span>
      </div>

      <div ref={box} data-testid="records" className="min-h-0 flex-1 overflow-auto">
        <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
          {items.map((item) => {
            const at = start + item.index;
            const row = chunks.get(Math.floor(at / CHUNK))?.[at % CHUNK];
            const open = row !== undefined && opened.has(row.index);
            return (
              <div
                key={item.key}
                data-index={item.index}
                ref={virtualizer.measureElement}
                className="absolute inset-x-0 top-0 border-b border-gray-100 dark:border-gray-800"
                style={{ transform: `translateY(${item.start}px)` }}
              >
                <button
                  type="button"
                  disabled={!row}
                  aria-expanded={open}
                  aria-label={row && t(open ? "details.close" : "details.open", { query: row.query })}
                  onClick={() => row && toggle(row.index)}
                  className={`${COLUMNS} h-10 w-full cursor-pointer items-center text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800`}
                >
                  {row && (
                    <>
                      <HiChevronRight aria-hidden className={`h-4 w-4 text-gray-500 ${open ? "rotate-90" : ""}`} />
                      <span className="truncate" title={row.query}>
                        {row.query}
                      </span>
                      <span className="truncate">
                        <TaxonName taxon={row.taxon} />
                      </span>
                      <span className="muted hidden truncate md:block">{t(`reasons.${row.reason}.label`)}</span>
                      <span className="hidden text-right tabular-nums md:block">{row.clade}</span>
                      <span className="hidden text-right tabular-nums md:block">
                        {row.scores && percent(row.scores.coverage)}
                      </span>
                      <span className="hidden text-right tabular-nums md:block">
                        {row.scores && number(row.scores.evidence)}
                      </span>
                    </>
                  )}
                </button>
                {open && <RecordDetails row={row} />}
              </div>
            );
          })}
        </div>
      </div>

      {total > PAGE && (
        <div className="flex items-center justify-end gap-2 border-t border-gray-200 px-3 py-1.5 text-sm dark:border-gray-700">
          <span className="muted tabular-nums">
            {t("results.page", { from: start + 1, to: start + count, total })}
          </span>
          <button
            type="button"
            className="button-quiet"
            aria-label={t("results.previous")}
            disabled={page === 0}
            onClick={() => turn(page - 1)}
          >
            <HiChevronLeft aria-hidden className="h-5 w-5" />
          </button>
          <button
            type="button"
            className="button-quiet"
            aria-label={t("results.next")}
            disabled={start + count >= total}
            onClick={() => turn(page + 1)}
          >
            <HiChevronRight aria-hidden className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
