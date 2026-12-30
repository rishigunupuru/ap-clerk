/** The frame around every screen: the font, the sidebar and the top bar. */
import type { Metadata } from "next";
import localFont from "next/font/local";
import { DEMO_NOTE } from "@/components/shell/nav-links";
import { ShellProvider } from "@/components/shell/shell-state";
import { Sidebar } from "@/components/shell/sidebar";
import { TopBar } from "@/components/shell/top-bar";
import "./globals.css";

const inter = localFont({ src: "./fonts/inter-latin.woff2", weight: "100 900", variable: "--font-inter" });

/** Extra letters, including the rupee sign. Browsers only use this file for the characters listed here. */
const interExtra = localFont({
  src: "./fonts/inter-latin-ext.woff2",
  weight: "100 900",
  variable: "--font-inter-extra",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+100-130, U+132-151, U+154-24F, U+1E00-1EFF, U+20A0-20AB, U+20AD-20C0" }],
});

export const metadata: Metadata = {
  title: { default: "AP Clerk", template: "%s | AP Clerk" },
  description: "Reads supplier invoices, checks them against orders and deliveries, and asks the right person when something is wrong.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${interExtra.variable} antialiased`}>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-40 focus:rounded-md focus:bg-sheet focus:px-3 focus:py-2">
          Skip to the content
        </a>
        <ShellProvider>
          <div className="min-h-dvh lg:grid lg:grid-cols-[var(--spacing-side)_minmax(0,1fr)]">
            <Sidebar />
            <div className="min-w-0">
              <TopBar />
              <main id="main" className="max-w-[95rem] p-4 lg:p-6">{children}</main>
              <p className="px-4 pt-2 pb-6 text-xs text-ink-faint lg:hidden">{DEMO_NOTE}</p>
            </div>
          </div>
        </ShellProvider>
      </body>
    </html>
  );
}
