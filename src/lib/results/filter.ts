/** The filter language of the explorer, after that of blutils-ui. */

export const TEXT_KEYS = ["q", "t", "rank", "status", "reason"] as const;
export type TextKey = (typeof TEXT_KEYS)[number];
export type Metric = "cov" | "ev";
export type Operator = ">=" | "<=" | ">" | "<";

export type FilterToken =
  | { kind: "text"; value: string }
  | { kind: TextKey; value: string }
  | { kind: "clade"; value: number }
  | { kind: Metric; op: Operator; value: number }
  | { kind: "is"; value: "placed" | "refused" };

const METRIC = /^(cov|ev)(>=|<=|>|<)(\d+(?:\.\d+)?)$/i;

/** Splits on whitespace, keeping "quoted text" (and key:"quoted text") whole. */
function splitItems(text: string): string[] {
  return text.match(/(?:[^\s"]+)?"[^"]*"?|[^\s"]+/g) ?? [];
}

function parseItem(item: string): FilterToken | undefined {
  const metric = METRIC.exec(item);
  if (metric) {
    return {
      kind: metric[1].toLowerCase() as Metric,
      op: metric[2] as Operator,
      value: Number(metric[3]),
    };
  }

  const unquote = (value: string) => value.replace(/^"/, "").replace(/"$/, "").trim();
  const colon = item.indexOf(":");

  if (colon > 0) {
    const key = item.slice(0, colon).toLowerCase();
    const value = unquote(item.slice(colon + 1));

    if (key === "clade" && /^\d+$/.test(value)) return { kind: "clade", value: Number(value) };
    if (key === "is" && (value === "placed" || value === "refused")) return { kind: "is", value };
    if ((TEXT_KEYS as readonly string[]).includes(key)) {
      return value ? { kind: key as TextKey, value } : undefined;
    }
  }

  const value = unquote(item);
  return value ? { kind: "text", value } : undefined;
}

/** An unknown `key:` is read as free text. */
export function parseFilter(text: string): FilterToken[] {
  return splitItems(text)
    .map(parseItem)
    .filter((token) => token !== undefined);
}

const quote = (value: string) => (/[\s"]/.test(value) ? `"${value.replace(/"/g, "")}"` : value);

export function serializeToken(token: FilterToken): string {
  switch (token.kind) {
    case "text":
      return quote(token.value);
    case "cov":
    case "ev":
      return `${token.kind}${token.op}${token.value}`;
    case "clade":
      return `clade:${token.value}`;
    default:
      return `${token.kind}:${quote(token.value)}`;
  }
}

export const serializeFilter = (tokens: FilterToken[]) => tokens.map(serializeToken).join(" ");

export function compare(actual: number, op: Operator, expected: number): boolean {
  switch (op) {
    case ">=":
      return actual >= expected;
    case "<=":
      return actual <= expected;
    case ">":
      return actual > expected;
    case "<":
      return actual < expected;
  }
}
