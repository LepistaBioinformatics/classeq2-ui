"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef } from "react";
import { useI18n } from "@/i18n";
import type { Group, Taxon } from "@/lib/results/store";
import { Pager } from "./Pager";
import { TaxonName } from "./TaxonName";

interface Props {
  groups: Group[];
  /** Records of all the groups, for the shares. */
  matched: number;
  colorOf: (taxon: Taxon) => string;
  onOpen: (key: string) => void;
  page: number;
  /** How many groups there are in all the pages. */
  total: number;
  onTurn: (page: number) => void;
}

/** How many taxa of a sample are drawn apart; the rest are drawn as one. */
const PARTS = 6;

export function GroupList({ groups, matched, colorOf, onOpen, page, total, onTurn }: Props) {
  const { t, number, percent } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: groups.length,
    getScrollElement: () => box.current,
    estimateSize: () => 72,
    getItemKey: (index) => groups[index].key,
    overscan: 8,
  });

  return (
    <div className="panel flex min-h-0 flex-1 flex-col overflow-hidden">
      <div ref={box} data-testid="groups" className="min-h-0 flex-1 overflow-auto">
        <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => {
            const group = groups[item.index];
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
                  onClick={() => onOpen(group.key)}
                  className="flex w-full cursor-pointer flex-col gap-2 px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  <span className="flex w-full flex-wrap items-baseline gap-x-3 sm:flex-nowrap">
                    <span className="w-full min-w-0 truncate font-medium sm:w-auto" title={group.label}>
                      {group.taxon ? <TaxonName taxon={group.taxon} /> : group.label}
                    </span>
                    {group.taxon?.rank && <span className="muted shrink-0 text-xs">{group.taxon.rank}</span>}
                    <span className="ml-auto shrink-0 text-sm tabular-nums">
                      {t("results.records", { count: group.count })}
                    </span>
                    <span className="muted w-14 shrink-0 text-right text-sm tabular-nums">
                      {percent(group.count / matched)}
                    </span>
                  </span>

                  {group.taxon ? (
                    <Bar parts={[{ width: group.count / matched, color: colorOf(group.taxon) }]} />
                  ) : (
                    <SampleParts group={group} colorOf={colorOf} />
                  )}

                  {group.taxon && group.onLeaf > 0 && (
                    <span className="muted text-xs">{t("results.onLeaf", { count: number(group.onLeaf) })}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <Pager page={page} total={total} onTurn={onTurn} />
    </div>
  );
}

function SampleParts({ group, colorOf }: { group: Group; colorOf: (taxon: Taxon) => string }) {
  const { t, number } = useI18n();
  const parts = group.parts!;
  const refused = parts.filter(({ taxon }) => taxon.kind === "refused");
  const named = parts.filter(({ taxon }) => taxon.kind !== "refused");
  const rest = named.slice(PARTS).reduce((sum, { count }) => sum + count, 0);

  const drawn = [
    ...named.slice(0, PARTS).map(({ taxon, count }) => ({
      key: taxon.key,
      label: <TaxonName taxon={taxon} />,
      count,
      color: colorOf(taxon),
    })),
    ...(rest > 0 ? [{ key: "others", label: t("results.others"), count: rest, color: "var(--series-other)" }] : []),
    ...refused.map(({ taxon, count }) => ({
      key: taxon.key,
      label: <TaxonName taxon={taxon} />,
      count,
      color: colorOf(taxon),
    })),
  ];

  return (
    <>
      <Bar parts={drawn.map(({ count, color }) => ({ width: count / group.count, color }))} />
      <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {drawn.map(({ key, label, count, color }) => (
          <span key={key} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2 w-2 rounded-[2px]" style={{ background: color }} />
            {label} <span className="muted tabular-nums">{number(count)}</span>
          </span>
        ))}
      </span>
    </>
  );
}

function Bar({ parts }: { parts: { width: number; color: string }[] }) {
  return (
    <span aria-hidden className="flex h-2 w-full gap-px overflow-hidden rounded-[3px] bg-gray-100 dark:bg-gray-800">
      {parts.map(({ width, color }, index) => (
        <span key={index} style={{ width: `${width * 100}%`, minWidth: 2, background: color }} />
      ))}
    </span>
  );
}
