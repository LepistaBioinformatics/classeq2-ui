import { HiChevronDown, HiChevronUp } from "react-icons/hi";
import { useI18n } from "@/i18n";

interface Props {
  label: string;
  /** Undefined when the table is not sorted by this column. */
  descending?: boolean;
  /** For a column of numbers: the sign goes before the label. */
  right?: boolean;
  onClick: () => void;
}

/** The head of a column that sorts its table. */
export function SortHeader({ label, descending, right, onClick }: Props) {
  const { t } = useI18n();
  const Icon = descending ? HiChevronDown : HiChevronUp;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group inline-flex max-w-full cursor-pointer items-center gap-0.5 hover:text-gray-900 dark:hover:text-white ${
        right ? "flex-row-reverse" : ""
      } ${descending === undefined ? "" : "font-semibold text-gray-900 dark:text-white"}`}
    >
      {label}
      <Icon
        aria-hidden
        className={`h-3.5 w-3.5 shrink-0 ${descending === undefined ? "opacity-0 group-hover:opacity-50" : ""}`}
      />
      {descending !== undefined && (
        <span className="sr-only">{t(descending ? "sort.descending" : "sort.ascending")}</span>
      )}
    </button>
  );
}
