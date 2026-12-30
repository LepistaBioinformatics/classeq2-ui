import { useI18n } from "@/i18n";
import type { Summary } from "@/lib/results/store";
import type { Status } from "@/lib/results/types";
import { StatusDots } from "./StatusDots";

interface Note {
  text: string;
  status?: Status;
}

/** `refusedElsewhere`: the refused reads that the watcher counted and did not keep. */
export function Totals({ summary, refusedElsewhere }: { summary: Summary; refusedElsewhere?: number }) {
  const { t, number, percent } = useI18n();
  const { matched, total, placed, refused, statuses, refusals } = summary;
  const share = (count: number) => percent(matched ? count / matched : 0);

  const figure = (label: string, value: number, aside: string | undefined, notes: Note[], status?: Status) => (
    <div>
      <dt className="muted text-xs">
        {label}
        <StatusDots status={status} className="ml-2" />
      </dt>
      <dd className="mb-1 flex flex-wrap items-baseline gap-x-2 lg:mt-0.5 lg:mb-1.5">
        <span className="text-2xl leading-tight font-semibold tracking-tight lg:text-[2rem]">{number(value)}</span>
        {aside && <span className="muted text-sm tabular-nums">{aside}</span>}
      </dd>
      {notes.map(({ text, status }) => (
        <dd key={text} className="muted text-xs tabular-nums">
          <StatusDots status={status} className="mr-2" />
          {text}
        </dd>
      ))}
    </div>
  );

  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-3 lg:grid-cols-1 lg:gap-y-7">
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
          status === "Unclassifiable" ? [] : { text: `${t(`statuses.${status}`)}: ${number(count)}`, status },
        ),
      )}
      {refusedElsewhere === undefined
        ? figure(
            t("results.totals.refused"),
            refused,
            share(refused),
            refusals.map(({ reason, count }) => ({ text: `${t(`reasons.${reason}.label`)}: ${number(count)}` })),
            "Unclassifiable",
          )
        : figure(
            t("results.totals.refused"),
            refusedElsewhere,
            undefined,
            [{ text: t("results.totals.notKept") }],
            "Unclassifiable",
          )}
    </dl>
  );
}
