/** The frame around every screen: fonts, header, footer. */
import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { SiteFooter, SiteHeader } from "@/components/shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "AP Clerk", template: "%s | AP Clerk" },
  description: "Reads supplier invoices, checks them against orders and deliveries, and asks the right person when something is wrong.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:bg-sheet focus:px-3 focus:py-2">
          Skip to the content
        </a>
        <SiteHeader />
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pb-20 sm:px-8">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
