import { en } from "./locales/en";
import { es } from "./locales/es";
import { ptBR } from "./locales/pt-BR";
import { zhCN } from "./locales/zh-CN";

/** The texts and the numbers of each language, without React: the main process of Electron uses them too. */

type Plural = { one?: string; few?: string; many?: string; other: string };

type Translated<T> = {
  [K in keyof T]: T[K] extends string ? string : T[K] extends { other: string } ? Plural : Translated<T[K]>;
};
export type Translation = Translated<typeof en>;

/** To add a language: write `locales/<tag>.ts` as a `Translation`, and add it here and to `LANGUAGES`. */
const MESSAGES = { en, "pt-BR": ptBR, es, "zh-CN": zhCN } satisfies Record<string, Translation>;
export type Locale = keyof typeof MESSAGES;

/** Each language by its own name. */
export const LANGUAGES: Record<Locale, string> = {
  en: "English",
  "pt-BR": "Português",
  es: "Español",
  "zh-CN": "中文",
};
export const LOCALES = Object.keys(LANGUAGES) as Locale[];

type Paths<T> = {
  [K in keyof T & string]: T[K] extends string | { other: string } ? K : `${K}.${Paths<T[K]>}`;
}[keyof T & string];

export type MessageKey = Paths<typeof en>;
export type Params = Record<string, string | number>;

/** The first language that is known, also by another country: `pt-PT` gives `pt-BR`. */
export function matchLocale(tags: readonly string[]): Locale | undefined {
  const base = (tag: string) => tag.toLowerCase().split("-")[0];
  for (const tag of tags) {
    const found = LOCALES.find((locale) => base(locale) === base(tag));
    if (found) return found;
  }
  return undefined;
}

export function lookup(locale: Locale, key: MessageKey, count: unknown): string {
  let node: unknown = MESSAGES[locale];
  for (const part of key.split(".")) node = (node as Record<string, unknown>)[part];
  if (typeof node === "string") return node;
  const plural = node as Plural;
  const category = new Intl.PluralRules(locale).select(Number(count)) as keyof Plural;
  return plural[category] ?? plural.other;
}

export function translator(locale: Locale) {
  const number = (value: number, options?: Intl.NumberFormatOptions) => value.toLocaleString(locale, options);
  const t = (key: MessageKey, params: Params = {}) =>
    lookup(locale, key, params.count).replace(/\{(\w+)\}/g, (whole, name) => {
      const value = params[name];
      return value === undefined ? whole : typeof value === "number" ? number(value) : value;
    });
  return { number, t };
}
