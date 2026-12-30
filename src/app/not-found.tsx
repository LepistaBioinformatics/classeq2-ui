"use client";

import Link from "next/link";
import { useI18n } from "@/i18n";

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center gap-4 py-24">
      <p>{t("shell.notFound")}</p>
      <Link href="/" className="button">
        {t("shell.toExplorer")}
      </Link>
    </div>
  );
}
