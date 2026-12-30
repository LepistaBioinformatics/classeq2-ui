import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { I18nProvider } from "@/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "classeq2 UI",
  description: "Explore the results of classeq2 in the browser. The files stay on your computer.",
};

/** Sets the theme before the first paint. */
const THEME_SCRIPT = `try{var m=localStorage.getItem("classeq2-ui:theme")}catch(e){}
if(m==="dark"||(m!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <I18nProvider locale="en">
          <Shell>{children}</Shell>
        </I18nProvider>
      </body>
    </html>
  );
}
