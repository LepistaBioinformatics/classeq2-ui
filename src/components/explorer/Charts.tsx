"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useI18n } from "@/i18n";
import type { Ask } from "@/lib/results/protocol";
import type { GroupPage, Summary, Taxon } from "@/lib/results/store";
import { useTip } from "../Tip";
import { TaxonName } from "./TaxonName";

const TAXA = 12;
const SAMPLES = 20;

/** The taxa with a colour of their own, in the order in which they are drawn. */
export type Palette = { taxon: Taxon; color: string }[];

interface Props {
  ask: Ask;
  filter: string;
  separator?: string;
  summary: Summary;
  palette: Palette;
  refusedElsewhere?: number;
}

export function Charts({ ask, filter, separator, summary, palette, refusedElsewhere }: Props) {
  const { t, number, percent } = useI18n();
  const [data, setData] = useState<{ taxa: GroupPage; samples: GroupPage }>();
  const { over, tip } = useTip();
  const { placed, refused, refusals } = summary;

  useEffect(() => {
    let current = true;
    void Promise.all([
      ask("groups", { filter, by: "taxon" }, 0, TAXA),
      ask("groups", { filter, by: "sample", separator }, 0, SAMPLES),
    ]).then(([taxa, samples]) => current && setData({ taxa, samples }));
    return () => {
      current = false;
    };
  }, [ask, filter, separator]);

  if (!data) return null;
  const colorOf = (taxon: Taxon) => palette.find((item) => item.taxon.key === taxon.key)?.color ?? "var(--series-other)";
  const taxa = data.taxa.groups.filter(({ taxon }) => taxon!.kind !== "refused");
  const restOfTaxa = placed - taxa.reduce((sum, { count }) => sum + count, 0);

  const ofPlaced = (count: number) => t("charts.ofPlaced", { share: percent(count / placed) });

  const bar = (label: ReactNode, count: number, share: string, most: number, color: string, key: string) => (
    <li
      key={key}
      className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] items-center gap-3 py-1 text-sm"
      {...over(
        <>
          <p className="font-semibold">{label}</p>
          <p>{t("results.records", { count })}</p>
          <p>{share}</p>
        </>,
      )}
    >
      <span className="truncate text-right">{label}</span>
      <span className="flex items-center gap-2">
        <span
          aria-hidden
          className="h-4 rounded-r"
          style={{ width: `calc((100% - 4rem) * ${count / most})`, minWidth: 2, background: color }}
        />
        <span className="tabular-nums">{number(count)}</span>
      </span>
    </li>
  );

  const mostTaxa = Math.max(restOfTaxa, ...taxa.map(({ count }) => count));
  const parts = data.samples.groups.map(({ key, label, count, parts }) => {
    const coloured = palette.map(({ taxon, color }) => ({
      key: taxon.key,
      label: <TaxonName taxon={taxon} />,
      color,
      count: parts!.find((part) => part.taxon.key === taxon.key)?.count ?? 0,
    }));
    const out = parts!.find(({ taxon }) => taxon.kind === "refused")?.count ?? 0;
    const others = count - out - coloured.reduce((sum, part) => sum + part.count, 0);
    return {
      key,
      label,
      count,
      parts: [
        ...coloured,
        { key: "others", label: t("results.others"), color: "var(--series-other)", count: others },
        { key: "refused", label: t("results.refused"), color: "var(--series-refused)", count: out },
      ].filter((part) => part.count > 0),
    };
  });
  const legend = new Map(parts.flatMap((sample) => sample.parts.map((part) => [part.key, part] as const)));
  const order = [...palette.map(({ taxon }) => taxon.key), "others", "refused"];

  return (
    <div className="grid min-h-0 flex-1 content-start gap-4 overflow-auto lg:grid-cols-2" data-testid="charts">
      <Panel title={t("charts.taxa")}>
        {placed === 0 ? (
          <p className="muted text-sm">{t("charts.nonePlaced")}</p>
        ) : (
          <ol data-testid="chart-taxa">
            {taxa.map(({ key, taxon, count }) =>
              bar(<TaxonName taxon={taxon!} />, count, ofPlaced(count), mostTaxa, colorOf(taxon!), key),
            )}
            {restOfTaxa > 0 && bar(t("results.others"), restOfTaxa, ofPlaced(restOfTaxa), mostTaxa, "var(--series-other)", "others")}
          </ol>
        )}
      </Panel>

      <Panel title={t("charts.reasons")}>
        {refusedElsewhere !== undefined ? (
          <p className="muted text-sm">{t("charts.reasonsNotKept", { count: refusedElsewhere })}</p>
        ) : refused === 0 ? (
          <p className="muted text-sm">{t("charts.noneRefused")}</p>
        ) : (
          <ol data-testid="chart-reasons">
            {refusals.map(({ reason, count }) =>
              bar(t(`reasons.${reason}.label`), count, t("charts.ofRefused", { share: percent(count / refused) }), refusals[0].count, "var(--series-single)", reason),
            )}
          </ol>
        )}
      </Panel>

      <Panel title={t("charts.samples")} wide>
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {order.flatMap((key) => {
            const part = legend.get(key);
            return part ? (
              <li key={key} className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: part.color }} />
                {part.label}
              </li>
            ) : (
              []
            );
          })}
        </ul>
        <ol data-testid="chart-samples">
          {parts.map((sample) => (
            <li
              key={sample.key}
              className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_7rem] items-center gap-3 py-1 text-sm"
            >
              <span className="truncate text-right" title={sample.label}>
                {sample.label}
              </span>
              <span aria-hidden className="flex h-4 gap-0.5 overflow-hidden rounded">
                {sample.parts.map((part) => (
                  <span
                    key={part.key}
                    style={{ flex: `${part.count} 0 2px`, background: part.color }}
                    {...over(
                      <>
                        <p className="font-semibold">{sample.label}</p>
                        <p>{part.label}</p>
                        <p>
                          {t("results.records", { count: part.count })}, {percent(part.count / sample.count)}
                        </p>
                      </>,
                    )}
                  />
                ))}
              </span>
              <span className="muted text-xs tabular-nums">{t("results.records", { count: sample.count })}</span>
            </li>
          ))}
        </ol>
        {data.samples.total > SAMPLES && (
          <p className="muted mt-2 text-xs">{t("charts.samplesOf", { shown: SAMPLES, total: data.samples.total })}</p>
        )}
      </Panel>
      {tip}
    </div>
  );
}

function Panel({ title, wide, children }: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <section className={`panel p-4 ${wide ? "lg:col-span-2" : ""}`}>
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}
