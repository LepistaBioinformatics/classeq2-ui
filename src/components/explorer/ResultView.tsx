"use client";

import { useEffect, useMemo, useState } from "react";
import { HiChevronLeft } from "react-icons/hi";
import { readSort, VIEWS, writeSort, type UrlState, type View } from "@/hooks/use-url-state";
import { useI18n } from "@/i18n";
import { parseFilter, serializeFilter } from "@/lib/results/filter";
import type { Ask, OpenTree } from "@/lib/results/protocol";
import type { Group, GroupBy, GroupPage, Selection, Summary, Taxon } from "@/lib/results/store";
import { Charts, type Palette } from "./Charts";
import { ExportButton } from "./ExportButton";
import { FilterBar } from "./FilterBar";
import { GroupList } from "./GroupList";
import { PAGE } from "./Pager";
import { RecordTable } from "./RecordTable";
import { TaxonName } from "./TaxonName";
import { Totals } from "./Totals";
import { TreePanel } from "./TreePanel";

const COLOURS = 8;

interface Props {
  ask: Ask;
  openTree: OpenTree;
  treeAddress?: string;
  /** Of the result, for the files saved from it. */
  name: string;
  separators: string[];
  url: UrlState;
  update: (change: Partial<UrlState>, step?: boolean) => void;
}

/** What is on screen for one state of the address, answered as a whole. */
interface Shown {
  key: string;
  summary: Summary;
  by?: GroupBy;
  selection: Selection;
  /** The groups, or the records when they are not grouped or a group is open. */
  groups?: GroupPage;
  open?: Group;
  page: number;
}

export function ResultView({ ask, openTree, treeAddress, name, separators, url, update }: Props) {
  const { t } = useI18n();
  const { view, filter, group } = url;
  // An empty separator, chosen by the user, is kept in the address as "none".
  const separator = url.separator === "none" ? undefined : (url.separator ?? separators[0]);
  const by = view === "taxon" || view === "sample" ? view : undefined;
  // An open group shows its records, so the switch tells "Records".
  const onScreen: View = group === undefined ? view : "table";
  const [shown, setShown] = useState<Shown>();
  // The page is that of one list: another filter or view starts at the first.
  const list = JSON.stringify([filter, by, separator]);
  const [turned, setTurned] = useState({ list, page: 0 });
  const page = turned.list === list ? turned.page : 0;
  const [palette, setPalette] = useState<Palette>([]);
  const [toggled, setToggled] = useState<number[]>([]);

  // A taxon keeps its colour whatever the filter: they are given once, to the
  // taxa with the most records of the whole result.
  useEffect(() => {
    void ask("groups", { filter: "", by: "taxon" }, 0, COLOURS + 1).then(({ groups }) =>
      setPalette(
        groups
          .filter(({ taxon }) => taxon!.kind !== "refused")
          .slice(0, COLOURS)
          .map(({ taxon }, index) => ({ taxon: taxon!, color: `var(--series-${index + 1})` })),
      ),
    );
  }, [ask]);

  const colorOf = useMemo(() => {
    const colours = new Map(palette.map(({ taxon, color }) => [taxon.key, color]));
    return (taxon: Taxon) =>
      taxon.kind === "refused" ? "var(--series-refused)" : (colours.get(taxon.key) ?? "var(--series-other)");
  }, [palette]);

  useEffect(() => {
    let current = true;
    const selection: Selection = { filter, by, separator, group: by && group };
    const key = JSON.stringify([selection, page]);

    void Promise.all([
      ask("summary", filter),
      by ? ask("groups", selection, page * PAGE, (page + 1) * PAGE) : undefined,
    ]).then(([summary, groups]) => {
      if (!current) return;
      setShown({ key, summary, by, selection, groups, open: groups?.open, page });
    });
    return () => {
      current = false;
    };
  }, [ask, filter, by, separator, group, page]);

  if (!shown) return null;
  const { summary, groups, open } = shown;
  const showsRecords = shown.by === undefined || open !== undefined;
  const total = open ? open.count : summary.matched;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row lg:gap-8">
      <aside className="shrink-0 lg:w-48 lg:overflow-y-auto lg:pt-3">
        <Totals summary={summary} refusedElsewhere={url.refused} />
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <FilterBar
          filter={filter}
          onChange={(next) => update({ filter: next })}
          ask={ask}
          footer={
            <>
              <div
                role="group"
                aria-label={t("results.views.label")}
                className="flex rounded-lg bg-gray-100 p-0.5 dark:bg-gray-700"
              >
                {VIEWS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={onScreen === item}
                    onClick={() => update({ view: item, group: undefined })}
                    className={`cursor-pointer rounded-md px-3 py-1 text-sm ${
                      onScreen === item
                        ? "bg-surface font-semibold shadow-sm dark:bg-gray-900"
                        : "muted hover:text-gray-900 dark:hover:text-white"
                    }`}
                  >
                    {t(`results.views.${item}`)}
                  </button>
                ))}
              </div>

              {((view === "sample" && !group) || view === "charts") && (
                <label className="muted flex items-center gap-2 text-sm">
                  {t("results.separator")}
                  <select
                    value={separator ?? "none"}
                    onChange={(event) => update({ separator: event.target.value })}
                    className="rounded-md border border-gray-300 bg-surface px-2 py-1 font-mono dark:border-gray-600 dark:bg-gray-800"
                  >
                    {[...new Set([...separators, ...(separator ? [separator] : [])])].map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                    <option value="none">{t("results.wholeName")}</option>
                  </select>
                </label>
              )}
              {onScreen !== "charts" && onScreen !== "tree" && (
                <ExportButton ask={ask} selection={shown.selection} sort={readSort(url.sort)} name={name} />
              )}
            </>
          }
        />

        {by && group !== undefined && (
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <button type="button" className="button-quiet" onClick={() => update({ group: undefined }, true)}>
              <HiChevronLeft aria-hidden className="h-4 w-4" />
              {t(`results.allGroups.${by}`)}
            </button>
            {open && (
              <h2 className="truncate font-semibold">{open.taxon ? <TaxonName taxon={open.taxon} /> : open.label}</h2>
            )}
          </div>
        )}

        {total === 0 || (shown.selection.group !== undefined && !open) ? (
          <div className="panel flex flex-1 flex-col items-center justify-center gap-3 p-8 text-sm">
            <p className="muted">{t("results.empty")}</p>
            {filter && (
              <button type="button" className="button" onClick={() => update({ filter: "" })}>
                {t("results.clearFilter")}
              </button>
            )}
          </div>
        ) : view === "charts" ? (
          <Charts
            ask={ask}
            filter={filter}
            separator={separator}
            summary={summary}
            palette={palette}
            refusedElsewhere={url.refused}
          />
        ) : view === "tree" ? (
          <TreePanel
            ask={ask}
            openTree={openTree}
            filter={filter}
            address={treeAddress}
            toggled={toggled}
            onToggle={(clade) =>
              setToggled((now) => (now.includes(clade) ? now.filter((item) => item !== clade) : [...now, clade]))
            }
            onRecords={(clade) =>
              update(
                {
                  view: "table",
                  filter: serializeFilter([
                    ...parseFilter(filter).filter(({ kind }) => kind !== "clade"),
                    { kind: "clade", value: clade },
                  ]),
                },
                true,
              )
            }
          />
        ) : showsRecords ? (
          <RecordTable
            key={shown.key}
            ask={ask}
            selection={shown.selection}
            total={total}
            sort={readSort(url.sort)}
            onSort={(sort) => update({ sort: writeSort(sort) })}
          />
        ) : (
          <GroupList
            key={shown.key}
            groups={groups!.groups}
            total={groups!.total}
            page={shown.page}
            onTurn={(to) => setTurned({ list, page: to })}
            matched={summary.matched}
            colorOf={colorOf}
            onOpen={(key) => update({ group: key }, true)}
          />
        )}
      </div>
    </div>
  );
}
