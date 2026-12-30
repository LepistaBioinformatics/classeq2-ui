type Value = string | number | undefined;

/** Lines put together before they go to the file, which the browser may keep out of the memory. */
const LINES = 5000;

/** A TSV file. The heads and the numbers are the same in every language of the interface. */
export function tsv(head: string[], rows: Iterable<Value[]>): Blob {
  const parts: Blob[] = [];
  let lines = [head.join("\t")];
  const flush = () => {
    parts.push(new Blob([`${lines.join("\n")}\n`]));
    lines = [];
  };

  for (const row of rows) {
    lines.push(row.map((value) => String(value ?? "").replace(/[\t\r\n]+/g, " ")).join("\t"));
    if (lines.length === LINES) flush();
  }
  if (lines.length > 0) flush();
  return new Blob(parts, { type: "text/tab-separated-values" });
}
