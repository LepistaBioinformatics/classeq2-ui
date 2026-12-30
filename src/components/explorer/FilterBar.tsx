"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { HiOutlineSearch, HiX } from "react-icons/hi";
import { useI18n } from "@/i18n";
import {
  parseFilter,
  serializeFilter,
  serializeToken,
  TEXT_KEYS,
  type FilterToken,
  type TextKey,
} from "@/lib/results/filter";
import type { Ask } from "@/lib/results/protocol";
import type { Suggestion } from "@/lib/results/store";

interface Props {
  filter: string;
  onChange: (filter: string) => void;
  ask: Ask;
  /** The last row of the box, below the filter buttons. */
  footer: ReactNode;
}

const PREFIXES = [
  ["q", "q:"],
  ["t", "t:"],
  ["rank", "rank:"],
  ["status", "status:"],
  ["reason", "reason:"],
  ["clade", "clade:"],
  ["cov", "cov>="],
  ["ev", "ev>="],
] as const;

/** The key and the value being typed at the end of the text. */
function typing(draft: string): { key: TextKey; partial: string; start: number } | undefined {
  const match = /(?:^|\s)(\w+):("[^"]*|[^\s"]*)$/.exec(draft);
  const key = match?.[1].toLowerCase();
  if (!match || !(TEXT_KEYS as readonly string[]).includes(key!)) return undefined;
  return { key: key as TextKey, partial: match[2].replace(/^"/, ""), start: match.index };
}

/** Free text and `key:value` tokens, shown as chips that can be removed. */
export function FilterBar({ filter, onChange, ask, footer }: Props) {
  const { t, number } = useI18n();
  const [draft, setDraft] = useState("");
  const [options, setOptions] = useState<Suggestion[]>([]);
  const [highlight, setHighlight] = useState(-1);
  const [focused, setFocused] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  const tokens = parseFilter(filter);
  const active = typing(draft);
  const open = focused && active !== undefined && options.length > 0;

  useEffect(() => {
    if (!active) return setOptions([]);
    let current = true;
    void ask("suggest", filter, active.key, active.partial).then((found) => current && setOptions(found));
    return () => {
      current = false;
    };
  }, [ask, filter, active?.key, active?.partial]);

  const write = (value: string) => {
    setDraft(value);
    setHighlight(-1);
  };

  const add = (added: FilterToken[]) => {
    const next = [...tokens];
    for (const token of added) {
      // `is:placed` and `is:refused` exclude each other.
      const same = next.findIndex((other) =>
        token.kind === "is" ? other.kind === "is" : serializeToken(other) === serializeToken(token),
      );
      if (same !== -1) next.splice(same, 1);
      next.push(token);
    }
    onChange(serializeFilter(next));
    write("");
  };

  const remove = (token: FilterToken) => onChange(serializeFilter(tokens.filter((other) => other !== token)));

  const pick = (value: string) => {
    if (active) add([...parseFilter(draft.slice(0, active.start)), { kind: active.key, value }]);
    input.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlight((at) => (at < 0 && step < 0 ? options.length - 1 : (at + step + options.length) % options.length));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (open && highlight >= 0) pick(options[highlight].value);
      else if (draft.trim()) add(parseFilter(draft));
    } else if (event.key === "Escape") {
      write("");
    } else if (event.key === "Backspace" && draft === "" && tokens.length > 0) {
      remove(tokens[tokens.length - 1]);
    }
  };

  const insert = (prefix: string) => {
    write(draft.trim() ? `${draft.trim()} ${prefix}` : prefix);
    input.current?.focus();
  };

  const toggle = (value: "placed" | "refused") => {
    const token = tokens.find((other) => other.kind === "is" && other.value === value);
    if (token) remove(token);
    else add([{ kind: "is", value }]);
  };

  return (
    <div data-testid="filter" className="panel relative focus-within:border-gray-400 dark:focus-within:border-gray-500">
      <div className="flex flex-wrap items-center gap-2 px-3 pt-2.5 pb-1">
        <HiOutlineSearch aria-hidden className="h-5 w-5 shrink-0 text-gray-500" />
        {tokens.map((token) => {
          const label = serializeToken(token);
          return (
            <span
              key={label}
              data-testid="chip"
              className="inline-flex max-w-full items-center gap-1 rounded-md bg-gray-100 py-0.5 pr-1 pl-2 text-sm dark:bg-gray-700"
            >
              <span className="truncate">{label}</span>
              <button
                type="button"
                aria-label={t("filter.remove", { filter: label })}
                className="cursor-pointer rounded p-0.5 hover:bg-gray-200 dark:hover:bg-gray-600"
                onClick={() => remove(token)}
              >
                <HiX aria-hidden className="h-3 w-3" />
              </button>
            </span>
          );
        })}
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-label={t("filter.label")}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && highlight >= 0 ? `${listId}-${highlight}` : undefined}
          value={draft}
          onChange={(event) => write(event.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={tokens.length === 0 ? t("filter.placeholder", { example: 't:"bacillus" cov>=0.8' }) : undefined}
          className="min-w-40 flex-1 bg-transparent py-0.5 placeholder:text-gray-500"
        />
        {tokens.length > 0 && (
          <button type="button" className="button-quiet" onClick={() => onChange("")}>
            {t("filter.clear")}
          </button>
        )}
      </div>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t("filter.suggestions", { key: t(`filter.keys.${active.key}`) })}
          className="panel absolute inset-x-3 top-full z-20 mt-1 max-h-72 overflow-auto py-1 shadow-lg"
        >
          {options.map(({ value, count }, index) => (
            <li
              key={value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === highlight}
              // Keeps the focus, so that the list does not close before the click.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(value)}
              onMouseEnter={() => setHighlight(index)}
              className={`flex cursor-pointer justify-between gap-4 px-3 py-1.5 text-sm ${
                index === highlight ? "bg-gray-100 dark:bg-gray-700" : ""
              }`}
            >
              <span className="truncate">{value}</span>
              <span className="muted tabular-nums">{number(count)}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-0.5 overflow-x-auto px-2 pb-1.5">
        {(["placed", "refused"] as const).map((value) => {
          const pressed = tokens.some((token) => token.kind === "is" && token.value === value);
          return (
            <button
              key={value}
              type="button"
              aria-pressed={pressed}
              className={`button-quiet text-xs ${pressed ? "bg-gray-200 font-medium dark:bg-gray-600" : ""}`}
              onClick={() => toggle(value)}
            >
              {t(`filter.${value}`)}
            </button>
          );
        })}
        <span aria-hidden className="mx-1 h-4 border-l border-gray-300 dark:border-gray-600" />
        {PREFIXES.map(([key, prefix]) => (
          <button key={key} type="button" className="button-quiet text-xs" onClick={() => insert(prefix)}>
            {t(`filter.keys.${key}`)}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 pt-1 pb-3">{footer}</div>
    </div>
  );
}
