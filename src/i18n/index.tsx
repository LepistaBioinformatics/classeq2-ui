"use client";

import { createContext, Fragment, useContext, type ReactNode } from "react";
import { en } from "./locales/en";

/**
 * To add a language: write `locales/<tag>.ts` as a `Translation`, add it here,
 * and give the reader a way to choose it.
 */
const MESSAGES = { en } satisfies Record<string, Translation<typeof en>>;
export type Locale = keyof typeof MESSAGES;

type Plural = { one?: string; few?: string; many?: string; other: string };

export type Translation<T> = {
  [K in keyof T]: T[K] extends string ? string : T[K] extends { other: string } ? Plural : Translation<T[K]>;
};

type Paths<T> = {
  [K in keyof T & string]: T[K] extends string | { other: string } ? K : `${K}.${Paths<T[K]>}`;
}[keyof T & string];

export type MessageKey = Paths<typeof en>;

function lookup(locale: Locale, key: MessageKey, count: unknown): string {
  let node: unknown = MESSAGES[locale];
  for (const part of key.split(".")) node = (node as Record<string, unknown>)[part];
  if (typeof node === "string") return node;
  const plural = node as Plural;
  const category = new Intl.PluralRules(locale).select(Number(count)) as keyof Plural;
  return plural[category] ?? plural.other;
}

function build(locale: Locale) {
  const number = (value: number, options?: Intl.NumberFormatOptions) => value.toLocaleString(locale, options);
  const show = (value: unknown) => (typeof value === "number" ? number(value) : (value as string));

  return {
    locale,
    number,
    percent: (value: number) => number(value, { style: "percent", maximumFractionDigits: 1 }),
    size: (bytes: number) => `${number(bytes / 1e6, { maximumFractionDigits: 1 })} MB`,
    dateTime: (value: string) => {
      const date = new Date(value);
      return Number.isNaN(date.getTime())
        ? value
        : date.toLocaleString(locale, { dateStyle: "medium", timeStyle: "medium" });
    },
    t: (key: MessageKey, params: Record<string, string | number> = {}) =>
      lookup(locale, key, params.count).replace(/\{(\w+)\}/g, (whole, name) =>
        name in params ? show(params[name]) : whole,
      ),
    /** `t` for messages whose placeholders are filled with elements. */
    rich: (key: MessageKey, params: Record<string, ReactNode>) =>
      // `split` with one capture group alternates text and placeholder names.
      lookup(locale, key, params.count)
        .split(/\{(\w+)\}/)
        .map((part, index) => <Fragment key={index}>{index % 2 === 0 ? part : show(params[part])}</Fragment>),
  };
}

export type I18n = ReturnType<typeof build>;

const I18nContext = createContext<I18n>(build("en"));

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <I18nContext.Provider value={build(locale)}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
