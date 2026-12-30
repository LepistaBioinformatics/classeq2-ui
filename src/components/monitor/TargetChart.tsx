import { useI18n } from "@/i18n";
import type { TargetPoint, TargetView } from "@/lib/detect/types";
import { useTip } from "../Tip";

/** The box in which the line is drawn; it takes the size of its place. */
const [WIDTH, HEIGHT] = [1000, 100];

/** The reads of a target after each file, against its limit. */
export function TargetChart({ target, className }: { target: TargetView & { history: TargetPoint[] }; className: string }) {
  const { t, number, dateTime } = useI18n();
  const { over, tip } = useTip();
  const { history, minReads } = target;
  const start = history[0].reads - history[0].added;
  const most = Math.max(1, minReads, history[history.length - 1].reads) * 1.25;

  const x = (index: number) => ((index + 1) / history.length) * WIDTH;
  const y = (reads: number) => HEIGHT - (reads / most) * HEIGHT;
  const line = [`M0 ${y(start)}`, ...history.map(({ reads }, index) => `L${x(index)} ${y(reads)}`)].join("");
  const last = history[history.length - 1];

  return (
    <div
      className={`relative ${className}`}
      role="img"
      aria-label={t("monitor.chartOf", { target: target.label, reads: last.reads, minReads, count: history.length })}
    >
      <svg
        aria-hidden
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full overflow-visible"
      >
        <path d={`${line}V${HEIGHT}H0Z`} fill="var(--series-single)" opacity={0.1} />
        <g fill="none">
          <path
            d={`M0 ${HEIGHT}H${WIDTH}`}
            className="stroke-gray-300 dark:stroke-gray-600"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={`M0 ${y(minReads)}H${WIDTH}`}
            className="stroke-gray-500 dark:stroke-gray-400"
            strokeWidth={1.5}
            strokeDasharray="6 4"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={line}
            stroke="var(--series-single)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </g>
      </svg>
      <span
        aria-hidden
        className="absolute h-2 w-2 -translate-1/2 rounded-full"
        style={{ left: "100%", top: `${y(last.reads)}%`, background: "var(--series-single)" }}
      />
      <span
        aria-hidden
        className="muted absolute left-0 -translate-y-full text-[0.6875rem] leading-tight"
        style={{ top: `${y(minReads)}%` }}
      >
        {t("monitor.limit", { minReads })}
      </span>
      <div className="absolute inset-0 flex">
        {history.map((point) => (
          <span
            key={point.file}
            className="flex-1 hover:bg-gray-500/15"
            {...over(
              <>
                <p className="font-semibold wrap-anywhere">{point.file}</p>
                <p>{dateTime(point.finished)}</p>
                <p>{t("monitor.added", { added: number(point.added), reads: number(point.reads) })}</p>
              </>,
            )}
          />
        ))}
      </div>
      {tip}
    </div>
  );
}
