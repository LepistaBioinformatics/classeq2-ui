import { expect, test } from "vitest";
import { en } from "./locales/en";
import { es } from "./locales/es";
import { ptBR } from "./locales/pt-BR";
import { zhCN } from "./locales/zh-CN";
import { matchLocale, translator } from "./messages";

/** Every text with its key, the forms of a plural apart. */
const texts = (node: object, at = ""): [string, string][] =>
  Object.entries(node).flatMap(([key, value]) =>
    typeof value === "string" ? [[at + key, value] as [string, string]] : texts(value, `${at}${key}.`),
  );
const placeholders = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(String).sort();

test.each(Object.entries({ es, ptBR, zhCN }))("%s fills the same placeholders as English", (_name, messages) => {
  const english = new Map(texts(en));
  for (const [key, text] of texts(messages)) {
    // The one of "The watcher is running" needs no count.
    if (key === "desktop.closing.other" || !english.has(key)) continue;
    expect(placeholders(text), key).toEqual(placeholders(english.get(key)!));
    expect(text.trim(), key).not.toBe("");
  }
});

test("takes the language of the reader, also of another country", () => {
  expect(matchLocale(["fr", "pt-PT"])).toBe("pt-BR");
  expect(matchLocale(["zh-Hans-CN"])).toBe("zh-CN");
  expect(matchLocale(["fr"])).toBeUndefined();
});

test("writes numbers and plurals as the language does", () => {
  expect(translator("pt-BR").t("results.records", { count: 1400 })).toBe("1.400 registros");
  expect(translator("pt-BR").t("results.records", { count: 1 })).toBe("1 registro");
  expect(translator("es").t("results.records", { count: 1_000_000 })).toBe("1.000.000 registros");
  expect(translator("zh-CN").t("results.records", { count: 1 })).toBe("1 条记录");
});
