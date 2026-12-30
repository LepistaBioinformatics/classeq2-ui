"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { COLUMNS, type Column } from "@/lib/results/store";
import type { Sort } from "@/lib/sort";

export type View = "taxon" | "sample" | "table" | "charts" | "tree";
export const VIEWS: readonly View[] = ["taxon", "sample", "table", "charts", "tree"];

export interface UrlState {
  view: View;
  filter: string;
  /** The group that is open, in a view of groups. */
  group?: string;
  separator?: string;
  /** The column that sorts the records, after a `-` when descending. */
  sort?: string;
  /** Address of the result. */
  path?: string;
  /** Address of the tree of its database. */
  tree?: string;
  /** Reads refused, for the records of the monitor, which do not hold them. */
  refused?: number;
}

const KEYS = { view: "v", filter: "f", group: "g", separator: "s", sort: "o", path: "p", tree: "tree", refused: "refused" } as const;

export function readSort(text: string | undefined): Sort<Column> | undefined {
  const column = COLUMNS.find((known) => known === text?.replace(/^-/, ""));
  return column && { column, descending: text!.startsWith("-") };
}

export const writeSort = (sort: Sort<Column> | undefined) => sort && `${sort.descending ? "-" : ""}${sort.column}`;

/** The state of the explorer, kept in the address so that a link shows the same. */
export function useUrlState(): [UrlState, (change: Partial<UrlState>, step?: boolean) => void] {
  const params = useSearchParams();

  const state = useMemo((): UrlState => {
    const view = VIEWS.find((known) => known === params.get(KEYS.view));
    const refused = Number(params.get(KEYS.refused) ?? NaN);
    return {
      view: view ?? "taxon",
      filter: params.get(KEYS.filter) ?? "",
      group: params.get(KEYS.group) ?? undefined,
      separator: params.get(KEYS.separator) ?? undefined,
      sort: params.get(KEYS.sort) ?? undefined,
      path: params.get(KEYS.path) ?? undefined,
      tree: params.get(KEYS.tree) ?? undefined,
      refused: Number.isNaN(refused) ? undefined : refused,
    };
  }, [params]);

  /** With `step`, the browser can go back to the state before. */
  const update = useCallback((change: Partial<UrlState>, step = false) => {
    const next = new URLSearchParams(window.location.search);
    for (const [name, value] of Object.entries(change)) {
      const key = KEYS[name as keyof UrlState];
      if (value === undefined || value === "" || (name === "view" && value === "taxon")) next.delete(key);
      else next.set(key, String(value));
    }
    const query = next.toString();
    const address = window.location.pathname + (query ? `?${query}` : "");
    window.history[step ? "pushState" : "replaceState"](null, "", address);
  }, []);

  return [state, update];
}
