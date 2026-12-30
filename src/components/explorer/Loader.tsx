"use client";

import { useRef, useState, type DragEvent } from "react";
import { HiOutlineUpload } from "react-icons/hi";
import { useI18n } from "@/i18n";
import type { LoadFailure } from "@/lib/results/protocol";

export type LoadStatus =
  | { phase: "idle" }
  | { phase: "reading"; name: string; bytes: number; total?: number }
  | { phase: "failed"; name: string; failure: LoadFailure | "address" };

interface Props {
  status: LoadStatus;
  onFile: (file: File) => void;
  onExample: () => void;
  onCancel: () => void;
}

export function Loader({ status, onFile, onExample, onCancel }: Props) {
  const { t, rich, size } = useI18n();
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  };

  return (
    <div className="flex-1 overflow-auto px-4">
      <section className="panel mx-auto my-10 flex w-full max-w-lg flex-col gap-6 p-8 sm:my-20">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight">{t("loader.title")}</h1>
          <p className="muted mt-2 text-sm">
            {rich("loader.description", { command: <code className="text-[0.9em]">cls place</code> })}
          </p>
        </header>

        {status.phase === "reading" ? (
          <div className="flex flex-col gap-3 py-6" role="status">
            <p className="truncate text-sm font-medium">{t("loader.reading", { name: status.name })}</p>
            <progress
              aria-label={t("loader.reading", { name: status.name })}
              className="h-1.5 w-full accent-brand-500"
              value={status.total ? status.bytes : undefined}
              max={status.total}
            />
            <div className="flex items-center justify-between text-sm">
              <span className="muted tabular-nums">
                {status.total
                  ? t("loader.readOf", { size: size(status.bytes), total: size(status.total) })
                  : t("loader.read", { size: size(status.bytes) })}
              </span>
              <button type="button" className="button-quiet" onClick={onCancel}>
                {t("loader.cancel")}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={drop}
            >
              <button
                type="button"
                onClick={() => input.current?.click()}
                className={`flex w-full cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-6 py-9 text-center hover:border-gray-400 dark:hover:border-gray-500 ${
                  over ? "border-brand-500 bg-gray-100 dark:bg-gray-700" : "border-gray-300 dark:border-gray-600"
                }`}
              >
                <HiOutlineUpload aria-hidden className="h-7 w-7 text-gray-500 dark:text-gray-400" />
                <span className="text-sm font-medium">{t("loader.choose")}</span>
                <span className="muted text-xs">{t("loader.privacy")}</span>
              </button>
              <input
                ref={input}
                type="file"
                data-testid="file"
                accept=".yaml,.yml,.jsonl,.json"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  // The same file can be chosen again after a failure.
                  event.target.value = "";
                  if (file) onFile(file);
                }}
              />
            </div>

            {status.phase === "failed" && (
              <p role="alert" className="text-sm wrap-anywhere text-red-700 dark:text-red-400">
                {t(`loader.failed.${status.failure}`, { name: status.name })}
              </p>
            )}

            <p className="text-sm">
              <button
                type="button"
                onClick={onExample}
                className="cursor-pointer font-medium text-brand-600 underline underline-offset-4 dark:text-brand-300"
              >
                {t("loader.example")}
              </button>
              <span className="muted mt-1 block text-xs">{t("loader.exampleNote")}</span>
            </p>
          </>
        )}
      </section>
    </div>
  );
}
