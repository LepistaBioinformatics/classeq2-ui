"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useI18n } from "@/i18n";
import type { Ask, OpenTree } from "@/lib/results/protocol";
import type { TreeNode, TreeView } from "@/lib/results/tree";
import { useTip } from "../Tip";
import { ITALIC } from "./TaxonName";

const ROW = 24;
const LEFT = 16;
/** The least width of a level. */
const LEVEL = 40;
/** For the names at the right of the tree. */
const LABELS = 340;
const COMMAND = "cls convert database -d <database>.cls --only-tree -f json -o tree";

type Failure = Awaited<ReturnType<OpenTree>>;

interface Props {
  ask: Ask;
  openTree: OpenTree;
  filter: string;
  /** Address of a tree, for a result that comes with one. */
  address?: string;
  /** The clades that the user opened or closed. */
  chosen: [clade: number, open: boolean][];
  onChoose: (clade: number, open: boolean) => void;
  onRecords: (clade: number) => void;
}

export function TreePanel({ ask, openTree, filter, address, chosen, onChoose, onRecords }: Props) {
  const { t } = useI18n();
  const [opened, setOpened] = useState(0);
  const [failure, setFailure] = useState<{ why: Failure; name: string }>();
  const [byLength, setByLength] = useState(false);
  /** Null when no tree was opened. */
  const [view, setView] = useState<TreeView | null>();

  const open = async (source: Parameters<OpenTree>[0], name: string) => {
    const why = await openTree(source);
    setFailure(why && { why, name });
    setOpened((times) => times + 1);
  };

  useEffect(() => {
    let current = true;
    void ask("tree", filter, chosen).then((answer) => {
      if (!current) return;
      setView(answer ?? null);
      if (!answer && address && opened === 0) void open({ kind: "url", url: address }, address);
    });
    return () => {
      current = false;
    };
  }, [ask, filter, chosen, opened, address]);

  const choose = (label: string, className: string) => (
    <label className={`${className} focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-300`}>
      {label}
      <input
        type="file"
        className="sr-only"
        data-testid="tree-file"
        onChange={({ currentTarget }) => {
          const file = currentTarget.files?.[0];
          // So that the same file can be chosen again.
          currentTarget.value = "";
          if (file) void open({ kind: "file", file }, file.name);
        }}
      />
    </label>
  );
  const alert = failure && (
    <p role="alert" className="text-sm wrap-anywhere text-red-700 dark:text-red-400">
      {t(`tree.failed.${failure.why!}`, { name: failure.name })}
    </p>
  );

  if (view === undefined || (view === null && address && opened === 0)) return null;
  if (view === null) {
    return (
      <div className="panel flex flex-1 flex-col items-center justify-center gap-4 overflow-auto p-8 text-center">
        <h2 className="font-semibold">{t("tree.open")}</h2>
        <p className="muted max-w-xl text-sm">{t("tree.help")}</p>
        <code className="max-w-full rounded bg-gray-100 px-3 py-2 text-xs wrap-anywhere dark:bg-gray-800">{COMMAND}</code>
        {alert}
        {choose(t("tree.choose"), "button")}
      </div>
    );
  }

  return (
    <div className="panel flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-gray-200 px-4 py-2 text-xs dark:border-gray-700">
        <p className="muted">{t("tree.legend")}</p>
        {view.tied > 0 && <p className="muted">{t("tree.tied", { count: view.tied })}</p>}
        {alert}
        <label className="ml-auto flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            className="accent-brand-500"
            checked={byLength}
            onChange={({ currentTarget }) => setByLength(currentTarget.checked)}
          />
          {t("tree.lengths")}
        </label>
        <span>{choose(t("tree.another"), "button-quiet")}</span>
      </div>
      <Drawing view={view} byLength={byLength} onChoose={onChoose} onRecords={onRecords} />
    </div>
  );
}

interface DrawingProps {
  view: TreeView;
  /** Draws the branches in their lengths, and else every level at the same distance. */
  byLength: boolean;
  onChoose: (clade: number, open: boolean) => void;
  onRecords: (clade: number) => void;
}

function Drawing({ view, byLength, onChoose, onRecords }: DrawingProps) {
  const { t, number } = useI18n();
  const { nodes, rows, most } = view;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [top, setTop] = useState(0);
  const { over, tip } = useTip();

  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) =>
      setSize({ width: contentRect.width, height: contentRect.height }),
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const levels = nodes.reduce((most, { level }) => Math.max(most, level), 1);
  const width = Math.max(size.width, 720, byLength ? 0 : LEFT + LABELS + levels * LEVEL);
  const right = width - LABELS;
  const xOf = ({ x, level }: TreeNode) => LEFT + (byLength ? x : level / levels) * (right - LEFT);
  const yOf = (y: number) => (y + 1) * ROW;
  // Only what is in the window, with one window more on each side.
  const [from, to] = [(top - size.height) / ROW, (top + 2 * size.height) / ROW];
  const inWindow = (low: number, high: number) => high >= from && low <= to;
  const radius = (own: number) => (own === 0 ? 0 : 3 + 7 * Math.sqrt(own / most));

  const press = (action: () => void) => ({
    tabIndex: 0,
    onClick: action,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      action();
    },
  });

  const about = (node: TreeNode): ReactNode => (
    <>
      <p className="font-semibold">{node.name ?? node.sequence ?? t("details.clade", { clade: String(node.id) })}</p>
      {node.name && node.sequence && <p>{node.sequence}</p>}
      <p>{[node.rank, t("details.clade", { clade: String(node.id) })].filter(Boolean).join(", ")}</p>
      <p>{t("tree.own", { count: node.own })}</p>
      {!node.leaf && <p>{t("tree.under", { count: node.under })}</p>}
      {!node.leaf && <p>{t("tree.sequences", { count: node.leaves })}</p>}
    </>
  );

  const link = (node: TreeNode, x: number, y: number) => (
    <text
      x={x}
      y={y}
      role="link"
      aria-label={t("tree.records", { count: node.own, clade: String(node.id) })}
      className="cursor-pointer font-semibold underline-offset-2 hover:underline"
      {...press(() => onRecords(node.id))}
    >
      {number(node.own)}
    </text>
  );

  return (
    <div
      ref={box}
      data-testid="tree"
      className="min-h-0 flex-1 overflow-auto"
      onScroll={({ currentTarget }) => setTop(currentTarget.scrollTop)}
    >
      <svg
        width={width}
        height={(rows + 1) * ROW}
        className="block fill-ink text-xs tabular-nums select-none dark:fill-gray-100"
        role="group"
        aria-label={t("results.views.tree")}
      >
        <g className="stroke-gray-400 dark:stroke-gray-500" strokeWidth={1.5}>
          {nodes.map((node) => {
            const parent = nodes[node.parent];
            const [x, y] = [xOf(node), yOf(node.y)];
            return (
              <g key={node.id}>
                {parent && inWindow(node.y, node.y) && <line x1={xOf(parent)} x2={x} y1={y} y2={y} />}
                {node.span && inWindow(...node.span) && (
                  <line x1={x} x2={x} y1={yOf(node.span[0])} y2={yOf(node.span[1])} />
                )}
              </g>
            );
          })}
        </g>

        {nodes.map((node) => {
          if (!inWindow(node.y, node.y)) return null;
          const [x, y] = [xOf(node), yOf(node.y)];
          const r = radius(node.own);
          const open = node.span !== undefined;
          const end = x + Math.max(r, node.leaf || open ? 3 : 12) + 6;
          // The ends of short branches are close together: their names go to one column.
          const text = byLength && !open ? right + 24 : end;
          const names = [node.name, node.sequence].filter(Boolean).join(" ");
          const counted = node.own > 0 ? `${number(node.own)} ` : "";

          return (
            <g key={node.id} data-testid="clade" data-clade={node.id} {...over(about(node))}>
              {!node.leaf && (
                <g
                  role="button"
                  aria-expanded={open}
                  aria-label={`${node.name ?? ""} ${t("details.clade", { clade: String(node.id) })}`.trim()}
                  className="cursor-pointer"
                  {...press(() => onChoose(node.id, !open))}
                >
                  <circle cx={x} cy={y} r={11} fill="transparent" />
                  {open ? (
                    <circle cx={x} cy={y} r={2.5} className="fill-gray-500" />
                  ) : (
                    <path d={`M${x} ${y}l12 -7v14z`} className="fill-gray-300 dark:fill-gray-600" />
                  )}
                  {r > 0 && <Dot x={x} y={y} r={r} />}
                </g>
              )}
              {node.leaf && r > 0 && <Dot x={x} y={y} r={r} />}

              {open ? (
                <g className="stroke-surface dark:stroke-surface-dark" strokeWidth={4} paintOrder="stroke">
                  {node.own > 0 && link(node, text, y + 4)}
                  {node.name && node.parent !== -1 && (
                    <text
                      x={Math.max(x - r - 5, 4)}
                      y={y - 5}
                      textAnchor={x > 150 ? "end" : "start"}
                      className={`pointer-events-none ${ITALIC.has(node.rank ?? "") ? "italic" : ""}`}
                    >
                      {node.name}
                    </text>
                  )}
                </g>
              ) : (
                <>
                  {text > end && (
                    <line x1={end} x2={text - 6} y1={y} y2={y} className="stroke-gray-200 dark:stroke-gray-700" />
                  )}
                  {node.own > 0 && link(node, text, y + 4)}
                  <text x={text + counted.length * 7.5} y={y + 4} className={node.under > 0 ? "" : "opacity-65"}>
                    {names || (node.leaf ? "" : t("tree.sequences", { count: node.leaves }))}
                    {names && !node.leaf && ` (${t("tree.sequences", { count: node.leaves })})`}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
      {tip}
    </div>
  );
}

const Dot = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <circle
    cx={x}
    cy={y}
    r={r}
    className="stroke-surface dark:stroke-surface-dark"
    strokeWidth={2}
    fill="var(--series-single)"
  />
);
