import type { Metadata } from "next";
import localFont from "next/font/local";
import { LANDING_COPY } from "@/lib/landing-copy";
import "./globals.css";

const figtree = localFont({
  src: "./fonts/figtree.woff2",
  variable: "--font-figtree",
  weight: "300 900",
  style: "normal",
  display: "swap",
});

const anybody = localFont({
  src: "./fonts/anybody.woff2",
  variable: "--font-anybody",
  weight: "100 900",
  style: "normal",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "50% 150%" }],
});

/**
 * Amharic (Ge'ez script) glyphs, which Figtree and Anybody lack. Loaded on demand for Ethiopic
 * text, including the language switch on English screens, instead of being preloaded.
 */
const ethiopic = localFont({
  src: "./fonts/noto-sans-ethiopic.woff2",
  variable: "--font-ethiopic",
  weight: "100 900",
  style: "normal",
  display: "swap",
  preload: false,
  declarations: [
    { prop: "font-stretch", value: "62.5% 100%" },
    {
      prop: "unicode-range",
      value: "U+0300-036F, U+1200-139F, U+200C-200D, U+2D80-2DDF, U+AB00-AB2F, U+1E7E0-1E7FF",
    },
  ],
});

export const metadata: Metadata = {
  title: LANDING_COPY.meta.title,
  description: LANDING_COPY.meta.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${figtree.variable} ${anybody.variable} ${ethiopic.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-paper font-sans text-ink">{children}</body>
    </html>
  );
}
