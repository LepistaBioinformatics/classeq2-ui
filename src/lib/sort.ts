export interface Sort<Column> {
  column: Column;
  descending: boolean;
}

/** A click on a column: its first direction, then the other, then the order of the source. */
export function nextSort<Column>(
  current: Sort<Column> | undefined,
  column: Column,
  descendingFirst: boolean,
): Sort<Column> | undefined {
  if (current?.column !== column) return { column, descending: descendingFirst };
  return current.descending === descendingFirst ? { column, descending: !descendingFirst } : undefined;
}

/** Numbers inside a name count as numbers: 2 comes before 10. */
export const NAMES = new Intl.Collator("en", { numeric: true });
