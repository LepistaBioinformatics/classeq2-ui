import type { ReactNode } from "react";
import { useI18n } from "@/i18n";
import type { Summary } from "@/lib/results/store";

/** `refusedElsewhere`: the refused reads that the watcher counted and did not keep. */
export function Totals({ summary, refusedElsewhere }: { summary: Summary; refusedElsewhere?: number }) {
  const { t, number, percent } = useI18n();
  const { matched, total, placed, onLeaf, refused } = summary;
  const share = (count: number) => t("results.totals.share", { share: percent(matched ? count / matched : 0) });

  const figure = (label: string, value: number, note: ReactNode) => (
    <div className="min-w-0">
      <dt className="muted text-xs">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{number(value)}</dd>
      <dd className="muted text-xs">{note}</dd>
    </div>
  );

  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-4">
      {figure(
        t("results.totals.queries"),
        matched,
        matched === total ? "\u00a0" : t("results.totals.ofTotal", { total })
      )}
      {figure(t("results.totals.placed"), placed, share(placed))}
      {figure(t("results.totals.onLeaf"), onLeaf, share(onLeaf))}
      {refusedElsewhere === undefined
        ? figure(
            t("results.totals.refused"),
            refused,
            summary.refusals.length > 0
              ? summary.refusals.map(({ reason, count }) => `${t(`reasons.${reason}.label`)} ${number(count)}`).join(", ")
              : share(refused)
          )
        : figure(t("results.totals.refused"), refusedElsewhere, t("results.totals.notKept"))}
    </dl>
  );
}
