import { useI18n } from "@/i18n";
import type { Taxon } from "@/lib/results/store";

/** Ranks whose names are written in italics. */
export const ITALIC = new Set(["genus", "species", "subspecies"]);

export function TaxonName({ taxon }: { taxon: Taxon }) {
  const { t } = useI18n();
  if (taxon.kind === "refused") return <span className="muted">{t("results.refused")}</span>;
  if (taxon.kind === "unnamed") return <span>{t("results.unnamed", { clade: taxon.label })}</span>;
  return <span className={ITALIC.has(taxon.rank ?? "") ? "italic" : undefined}>{taxon.label}</span>;
}
