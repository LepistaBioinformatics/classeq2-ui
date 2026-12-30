"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useI18n } from "@/i18n";
import { LanguageSelect } from "./LanguageSelect";
import { ThemeToggle } from "./ThemeToggle";

const BOOK = "https://github.com/LepistaBioinformatics/classeq2/tree/main/docs";
const SOURCE = "https://github.com/LepistaBioinformatics/classeq2-ui";
const DOCS = `${SOURCE}/blob/main/docs/README.md`;
const LAB = "https://lepista.com.br";

/** The page fills the window; each view scrolls its own content. */
export function Shell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const onMonitor = usePathname().startsWith("/monitor");

  const page = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-lg px-3 py-1.5 text-sm ${
        active
          ? "bg-gray-100 font-semibold dark:bg-gray-700 dark:text-white"
          : "muted hover:text-gray-900 dark:hover:text-white"
      }`}
    >
      {label}
    </Link>
  );
  const outside = (href: string, label: string) => (
    <a href={href} target="_blank" rel="noreferrer" className="muted hidden hover:underline lg:inline">
      {label}
    </a>
  );

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex shrink-0 items-center gap-1 px-4 py-2.5 sm:gap-3 sm:px-6">
        <Link href="/" aria-label="classeq2 UI" className="flex shrink-0 items-center gap-2.5 text-lg font-semibold whitespace-nowrap">
          <Mark />
          <span className="max-sm:hidden">classeq2 UI</span>
        </Link>
        <nav className="flex gap-1 sm:ml-2">
          {page("/", t("shell.explorer"), !onMonitor)}
          {page("/monitor/", t("shell.monitor"), onMonitor)}
        </nav>
        <div className="ml-auto flex items-center gap-5 text-sm">
          {outside(DOCS, t("shell.docs"))}
          {outside(BOOK, t("shell.book"))}
          {outside(SOURCE, t("shell.source"))}
          {outside(LAB, t("shell.lab"))}
          <LanguageSelect />
          <ThemeToggle />
        </div>
      </header>
      <main className="flex min-h-0 flex-1 flex-col">{children}</main>
    </div>
  );
}

function Mark() {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className="h-7 w-7">
      <rect width="32" height="32" rx="7" fill="#7b49a0" />
      <path
        d="M6 16h5M11 8.5v15M11 8.5h13M11 23.5h5M16 19v9M16 19h8M16 28h4"
        fill="none"
        stroke="#fbfbfd"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24.5" cy="19" r="2.7" fill="#feb326" />
    </svg>
  );
}
