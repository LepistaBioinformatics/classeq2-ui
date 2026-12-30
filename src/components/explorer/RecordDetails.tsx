import type { ReactNode } from "react";
import { useI18n } from "@/i18n";
import type { Row } from "@/lib/results/store";
import { StatusDots } from "./StatusDots";

export function RecordDetails({ row }: { row: Row }) {
  const { t, number, percent } = useI18n();
  const { annotations, scores, leaf, proposals } = row;

  const item = (label: string, content: ReactNode) => (
    <div>
      <dt className="muted text-xs">{label}</dt>
      <dd className="mt-0.5 wrap-anywhere">{content}</dd>
    </div>
  );

  return (
    <dl className="grid gap-x-10 gap-y-4 text-sm @xl:grid-cols-2">
      <div className="flex flex-col gap-4">
        {item(
          t("columns.result"),
          <>
            <StatusDots status={row.status} className="mr-2" />
            {t(`reasons.${row.reason}.label`)}
            <span className="muted block">{t(`reasons.${row.reason}.meaning`)}</span>
          </>,
        )}
        {row.message && item(t("details.message"), <code className="text-xs">{row.message}</code>)}
        {row.clade !== undefined && item(t("details.placedAt"), t("details.clade", { clade: String(row.clade) }))}
        {leaf && item(t("details.leaf"), leaf.name ?? t("details.clade", { clade: String(leaf.id) }))}
        {proposals &&
          item(
            t("details.proposals"),
            <ul>
              {proposals.map(({ clade, one }) => (
                <li key={clade}>{t("details.proposal", { clade: String(clade), one })}</li>
              ))}
            </ul>,
          )}
        {scores &&
          item(
            t("details.scores"),
            <ul>
              <li>{t("details.coverage", { value: percent(scores.coverage) })}</li>
              <li>{t("details.evidence", { count: number(scores.evidence) })}</li>
              <li>{t("details.rival", { count: number(scores.rival) })}</li>
            </ul>,
          )}
      </div>

      {row.taxon.kind !== "refused" &&
        item(
          t("details.lineage"),
          annotations.length === 0 ? (
            <span className="muted">{t("details.noLineage")}</span>
          ) : (
            <ol className="flex flex-col gap-2 border-l border-gray-300 pl-3 dark:border-gray-600">
              {annotations.map((annotation) => (
                <li key={annotation.clade}>
                  {annotation.name}{" "}
                  <span className="muted text-xs">
                    {[
                      annotation.rank,
                      t("details.clade", { clade: String(annotation.clade) }),
                      annotation.taxid !== undefined && t("details.taxid", { taxid: String(annotation.taxid) }),
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                  {annotation.tags.map(({ tag, value }, index) => (
                    <span key={index} className="muted block text-xs">
                      {tag}: {value}
                    </span>
                  ))}
                </li>
              ))}
            </ol>
          ),
        )}
    </dl>
  );
}
