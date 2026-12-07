import type { Metadata } from "next";
import { Nunito } from "next/font/google";
import { connection } from "next/server";
import { SITE_NAME, SITE_URL } from "@/lib/copy";
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800", "900"],
  display: "swap",
  variable: "--font-nunito",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME}: free US recall lookup for baby and kids products`,
    template: `%s | ${SITE_NAME}`,
  },
  description:
    "Look up official US recalls for car seats, cribs, strollers, toys and more. Free, fast and easy to understand.",
  applicationName: SITE_NAME,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: `${SITE_NAME}: free US recall lookup for baby and kids products`,
    description:
      "Look up official US recalls for car seats, cribs, strollers, toys and more.",
    url: SITE_URL,
  },
};

export const instant = false;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await connection();
  return (
    <html lang="en" className={`${nunito.variable} h-full`}>
      <body className="min-h-full bg-paper font-sans text-ink antialiased">
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-3 focus:text-white"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
