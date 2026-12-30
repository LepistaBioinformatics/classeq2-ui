import { useState } from "react";
import { HiDownload } from "react-icons/hi";
import { useI18n } from "@/i18n";
import type { Ask } from "@/lib/results/protocol";
import type { Column, Selection } from "@/lib/results/store";
import type { Sort } from "@/lib/sort";

interface Props {
  ask: Ask;
  selection: Selection;
  sort?: Sort<Column>;
  /** Of the result, without its extension. */
  name: string;
}

/** Saves what is on screen, in all its pages, as a TSV file. */
export function ExportButton({ ask, selection, sort, name }: Props) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const { by, group } = selection;
  const what = by === undefined || group !== undefined ? "records" : by;

  const save = async () => {
    setBusy(true);
    try {
      const file = await (what === "records" ? ask("exportRecords", selection, sort) : ask("exportGroups", selection));
      const address = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = address;
      link.download = `${name}.${what}.tsv`;
      link.click();
      // The browser reads the address after the click.
      setTimeout(() => URL.revokeObjectURL(address), 60_000);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className="button-quiet ml-auto"
      disabled={busy}
      title={t(`results.export.${what}`)}
      onClick={() => void save()}
    >
      <HiDownload aria-hidden className="h-4 w-4" />
      {t("results.export.label")}
    </button>
  );
}
