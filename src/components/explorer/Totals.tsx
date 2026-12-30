import { useI18n } from "@/i18n";
import type { Summary } from "@/lib/results/store";

/** `refusedElsewhere`: the refused reads that the watcher counted and did not keep. */
export function Totals({ summary, refusedElsewhere }: { summary: Summary; refusedElsewhere?: number }) {
  const { t, number, percent } = useI18n();
  const { matched, total, placed, refused, statuses, refusals } = summary;
  const share = (count: number) => percent(matched ? count / matched : 0);

  const figure = (label: string, value: number, aside: string | undefined, notes: string[]) => (
    <div>
      <dt className="muted text-xs">{label}</dt>
      <dd>
        <span className="text-xl font-semibold tabular-nums">{number(value)}</span>
        {aside && <span className="muted ml-2 text-sm tabular-nums">{aside}</span>}
      </dd>
      {notes.map((note) => (
        <dd key={note} className="muted text-xs tabular-nums">
          {note}
        </dd>
      ))}
    </div>
  );

  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-3">
      {figure(
        t("results.totals.queries"),
        matched,
        matched === total ? undefined : t("results.totals.ofTotal", { total }),
        [],
      )}
      {figure(
        t("results.totals.placed"),
        placed,
        share(placed),
        statuses.flatMap(({ status, count }) =>
          status === "Unclassifiable" ? [] : `${t(`statuses.${status}`)}: ${number(count)}`,
        ),
      )}
      {refusedElsewhere === undefined
        ? figure(
            t("results.totals.refused"),
            refused,
            share(refused),
            refusals.map(({ reason, count }) => `${t(`reasons.${reason}.label`)}: ${number(count)}`),
          )
        : figure(t("results.totals.refused"), refusedElsewhere, undefined, [t("results.totals.notKept")])}
    </dl>
  );
}
