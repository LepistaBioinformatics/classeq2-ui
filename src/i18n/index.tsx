"use client";

import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from "react";
import { LOCALES, lookup, matchLocale, translator, type Locale, type MessageKey } from "./messages";

const KEY = "classeq2-ui:language";

function build(locale: Locale, setLocale: (locale: Locale) => void) {
  const { number, t } = translator(locale);

  return {
    locale,
    setLocale,
    number,
    t,
    percent: (value: number) => number(value, { style: "percent", maximumFractionDigits: 1 }),
    size: (bytes: number) => `${number(bytes / 1e6, { maximumFractionDigits: 1 })} MB`,
    dateTime: (value: string) => {
      const date = new Date(value);
      return Number.isNaN(date.getTime())
        ? value
        : date.toLocaleString(locale, { dateStyle: "medium", timeStyle: "medium" });
    },
    /** `t` for messages whose placeholders are filled with elements. */
    rich: (key: MessageKey, params: Record<string, ReactNode>) =>
      // `split` with one capture group alternates text and placeholder names.
      lookup(locale, key, params.count)
        .split(/\{(\w+)\}/)
        .map((part, index) => {
          const value = params[part];
          return (
            <Fragment key={index}>
              {index % 2 === 0 ? part : typeof value === "number" ? number(value) : value}
            </Fragment>
          );
        }),
  };
}

export type I18n = ReturnType<typeof build>;

const I18nContext = createContext<I18n>(build("en", () => {}));

/** The language that was chosen before, or else that of the browser or of the computer. */
function preferred(): Locale {
  try {
    const stored = localStorage.getItem(KEY);
    const known = LOCALES.find((locale) => locale === stored);
    if (known) return known;
  } catch {
    // Without storage the choice lasts for this visit.
  }
  return matchLocale(window.classeq?.languages ?? navigator.languages) ?? "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  // The exported page is in English; the language of the reader comes when it runs.
  const [locale, setLocale] = useState<Locale>("en");
  useEffect(() => setLocale(preferred()), []);

  useEffect(() => {
    document.documentElement.lang = locale;
    window.classeq?.setLanguage(locale);
  }, [locale]);

  const choose = (next: Locale) => {
    setLocale(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // As above.
    }
  };

  return <I18nContext.Provider value={build(locale, choose)}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
