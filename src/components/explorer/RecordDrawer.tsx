import { useEffect, useRef, useState } from "react";
import { HiX } from "react-icons/hi";
import { useI18n } from "@/i18n";
import type { Row } from "@/lib/results/store";
import { RecordDetails } from "./RecordDetails";
import { TaxonName } from "./TaxonName";

/** The details of a record, over the right side of the window. It slides in and out. */
export function RecordDrawer({ row, onClosed }: { row: Row; onClosed: () => void }) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => dialog.current!.showModal(), []);

  return (
    <dialog
      ref={dialog}
      data-closing={closing || undefined}
      aria-labelledby="record-name"
      className="drawer fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-none bg-surface text-ink md:w-[75vw] md:border-l md:border-gray-200 lg:w-[62vw] dark:bg-surface-dark dark:text-gray-100 dark:md:border-gray-700"
      onCancel={(event) => {
        event.preventDefault();
        setClosing(true);
      }}
      // The content fills the dialog, so a click on the dialog itself is outside it.
      onClick={(event) => event.target === event.currentTarget && setClosing(true)}
      onAnimationEnd={(event) => closing && !event.nativeEvent.pseudoElement && dialog.current!.close()}
      onClose={onClosed}
    >
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-start gap-4 border-b border-gray-200 px-4 py-4 sm:px-6 dark:border-gray-700">
          <div className="min-w-0 flex-1 lg:max-w-[46vw]">
            <h2 id="record-name" className="font-semibold wrap-anywhere">
              {row.query}
            </h2>
            <p className="muted text-sm">
              <TaxonName taxon={row.taxon} />
            </p>
          </div>
          <button
            type="button"
            className="button-quiet ml-auto shrink-0"
            aria-label={t("details.close")}
            onClick={() => setClosing(true)}
          >
            <HiX aria-hidden className="h-5 w-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <div className="@container lg:max-w-[46vw]">
            <RecordDetails row={row} />
          </div>
        </div>
      </div>
    </dialog>
  );
}
