"use client";

import { HiOutlineTranslate } from "react-icons/hi";
import { useI18n } from "@/i18n";
import { LANGUAGES, LOCALES, type Locale } from "@/i18n/messages";

export function LanguageSelect() {
  const { t, locale, setLocale } = useI18n();
  return (
    <label className="muted relative flex items-center gap-1" title={t("shell.language")}>
      <HiOutlineTranslate aria-hidden className="h-5 w-5" />
      <select
        aria-label={t("shell.language")}
        value={locale}
        onChange={({ currentTarget }) => setLocale(currentTarget.value as Locale)}
        // On a small screen the icon alone, with the list over it.
        className="cursor-pointer rounded-md bg-transparent py-1 text-sm max-sm:absolute max-sm:inset-0 max-sm:opacity-0 hover:text-gray-900 dark:hover:text-white"
      >
        {LOCALES.map((item) => (
          <option key={item} value={item} lang={item} className="bg-surface text-ink dark:bg-gray-800 dark:text-gray-100">
            {LANGUAGES[item]}
          </option>
        ))}
      </select>
    </label>
  );
}
