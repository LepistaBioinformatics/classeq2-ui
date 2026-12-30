import { HiChevronLeft, HiChevronRight } from "react-icons/hi";
import { useI18n } from "@/i18n";

/** Browsers limit the height of an element, so a long list is cut in pages. */
export const PAGE = 10_000;

/** Nothing when the list fits in one page. */
export function Pager({ page, total, onTurn }: { page: number; total: number; onTurn: (page: number) => void }) {
  const { t } = useI18n();
  if (total <= PAGE) return null;
  const start = page * PAGE;

  const turn = (label: string, to: number, disabled: boolean, Icon: typeof HiChevronLeft) => (
    <button type="button" className="button-quiet" aria-label={label} disabled={disabled} onClick={() => onTurn(to)}>
      <Icon aria-hidden className="h-5 w-5" />
    </button>
  );

  return (
    <div className="flex shrink-0 items-center justify-end gap-2 border-t border-gray-200 px-3 py-1.5 text-sm dark:border-gray-700">
      <span className="muted tabular-nums">
        {t("results.page", { from: start + 1, to: Math.min(start + PAGE, total), total })}
      </span>
      {turn(t("results.previous"), page - 1, page === 0, HiChevronLeft)}
      {turn(t("results.next"), page + 1, start + PAGE >= total, HiChevronRight)}
    </div>
  );
}
