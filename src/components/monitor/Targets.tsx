import { useEffect, useRef, useState } from "react";
import { HiCheckCircle, HiFastForward } from "react-icons/hi";
import { useI18n } from "@/i18n";
import type { TargetView } from "@/lib/detect/types";
import { TargetChart } from "./TargetChart";

const GAP = 8;
/** The least width of a card, narrower in a low window; `w-64` and `tall:w-80` below. */
const CARD = { low: 256, tall: 320 };
/** Of the small cards, in pixels a second, and about their width. */
const SPEED = 35;
const SMALL = 220;
/** How many times faster the row goes when the user asks for it. */
const FAST = 10;
/** The button beside the row, with the gap. */
const BUTTON = 40;

/** The last found first, and then those that were not found, as the configuration lists them. */
export function newestFirst(targets: TargetView[]): TargetView[] {
  const time = ({ notice }: TargetView) => (notice ? Date.parse(notice) : -Infinity);
  return targets.toSorted((a, b) => (time(a) === time(b) ? 0 : time(b) - time(a)));
}

/** Large cards for as many as there is room for. The others go by below them, so that none is lost from sight. */
export function Targets({ targets, showDatabase }: { targets: TargetView[]; showDatabase: boolean }) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [tall, setTall] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const [fast, setFast] = useState(false);

  // The speed of the animation, and not its duration: the row goes on from where it is.
  useEffect(() => {
    for (const animation of row.current?.getAnimations() ?? []) animation.updatePlaybackRate(fast ? FAST : 1);
  }, [fast]);

  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => setWidth(contentRect.width));
    observer.observe(box.current!);
    // The same height as the variant `tall` of globals.css.
    const media = matchMedia("(min-height: 900px)");
    const follow = () => setTall(media.matches);
    follow();
    media.addEventListener("change", follow);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", follow);
    };
  }, []);

  const ordered = newestFirst(targets);
  const room = Math.max(1, Math.floor((width + GAP) / ((tall ? CARD.tall : CARD.low) + GAP)));
  const rest = ordered.slice(room);
  const rowWidth = Math.max(0, width - BUTTON);
  const keyOf = (target: TargetView) => targets.indexOf(target);

  const small = (copy: boolean) => (
    <ul
      aria-hidden={copy || undefined}
      data-testid={copy ? undefined : "older-targets"}
      // Each copy fills the row, so that a target is not seen twice at once. In
      // pixels: the row moves by half of its width, which must be one copy.
      style={{ minWidth: rowWidth }}
      className={`flex shrink-0 gap-2 pr-2 ${copy ? "motion-reduce:hidden" : ""}`}
    >
      {rest.map((target) => (
        <SmallTarget key={keyOf(target)} target={target} showDatabase={showDatabase} copy={copy} />
      ))}
    </ul>
  );

  return (
    <div className="panel flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto p-2">
      <div ref={box} className="flex min-h-max flex-1 flex-col gap-2">
        <ul className="flex flex-1 gap-2" data-testid="targets">
          {width > 0 &&
            ordered
              .slice(0, room)
              .map((target) => (
                <Target key={keyOf(target)} target={target} showDatabase={showDatabase} grow={rest.length > 0} />
              ))}
        </ul>
        {width > 0 && rest.length > 0 && (
          <div className="flex shrink-0 items-center gap-2">
            <div
              // It stops under the pointer, or with the focus of the keyboard, and can then be scrolled.
              tabIndex={0}
              role="group"
              aria-label={t("monitor.olderTargets")}
              className="ticker min-w-0 flex-1 overflow-x-auto rounded-md"
            >
              <div
                ref={row}
                className="ticker-row flex w-max"
                style={{ animationDuration: `${Math.max(rowWidth, rest.length * SMALL) / SPEED}s` }}
              >
                {small(false)}
                {small(true)}
              </div>
            </div>
            <button
              type="button"
              aria-pressed={fast}
              aria-label={t("monitor.faster")}
              title={t("monitor.faster")}
              className={`button-quiet h-8 px-2 motion-reduce:hidden ${fast ? "bg-gray-200 dark:bg-gray-600" : ""}`}
              onClick={() => setFast(!fast)}
              // Back to its pace once the user looks at the cards.
              onPointerLeave={() => setFast(false)}
              onBlur={() => setFast(false)}
            >
              <HiFastForward aria-hidden className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** `grow`: takes the room that is left, when there are cards enough to fill the row. */
function Target({ target, showDatabase, grow }: { target: TargetView; showDatabase: boolean; grow: boolean }) {
  const { t, rich, number, dateTime } = useI18n();
  const { label, rank, database, reads, minReads, notice, history } = target;
  const about = [rank, showDatabase && database].filter(Boolean).join(", ");

  return (
    <li
      className={`flex min-h-max w-64 shrink-0 flex-col justify-center gap-1.5 rounded-lg bg-canvas px-4 py-2.5 tall:w-80 tall:gap-3 dark:bg-canvas-dark ${grow ? "grow" : ""}`}
      data-testid="target"
    >
      <h3 className="shrink-0 truncate text-sm font-medium tall:text-lg" title={label}>
        {label}
        {about && <span className="muted ml-2 text-xs font-normal">{about}</span>}
      </h3>
      {reads === undefined ? (
        <p className="muted text-sm">{t("monitor.unknownReads")}</p>
      ) : (
        <>
          <p className="muted text-sm tabular-nums">
            {rich("monitor.reads", {
              reads: <strong className="text-3xl font-bold text-ink tall:text-5xl dark:text-white">{number(reads)}</strong>,
              minReads: number(minReads),
            })}
          </p>
          <span aria-hidden className="h-2 shrink-0 overflow-hidden rounded-[3px] bg-gray-100 tall:h-3 dark:bg-gray-700">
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
        <p className="flex items-center gap-1 text-xs font-medium" style={{ color: "var(--found)" }}>
          <HiCheckCircle aria-hidden className="h-4 w-4 shrink-0" />
          {t("monitor.found", { when: dateTime(notice) })}
        </p>
      ) : (
        <p className="muted text-xs">{t("monitor.notFound")}</p>
      )}
      {history && (
        <TargetChart target={{ ...target, history }} className="mt-1 mr-1 hidden min-h-12 flex-1 tall:block" />
      )}
    </li>
  );
}

function SmallTarget({ target, showDatabase, copy }: { target: TargetView; showDatabase: boolean; copy: boolean }) {
  const { t, number, dateTime } = useI18n();
  const { label, database, reads, minReads, notice } = target;
  return (
    <li
      className="flex h-8 shrink-0 items-center gap-2 rounded-md bg-canvas px-3 text-xs whitespace-nowrap dark:bg-canvas-dark"
      data-testid={copy ? undefined : "older-target"}
      title={notice ? t("monitor.found", { when: dateTime(notice) }) : t("monitor.notFound")}
    >
      {notice ? (
        <HiCheckCircle
          role="img"
          aria-label={t("monitor.found", { when: dateTime(notice) })}
          className="h-4 w-4"
          style={{ color: "var(--found)" }}
        />
      ) : (
        <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: "var(--series-other)" }} />
      )}
      <span className="font-medium">{label}</span>
      {showDatabase && <span className="muted">{database}</span>}
      <span className="muted tabular-nums">
        <strong className="text-ink dark:text-white">{reads === undefined ? "?" : number(reads)}</strong> /{" "}
        {number(minReads)}
      </span>
    </li>
  );
}
