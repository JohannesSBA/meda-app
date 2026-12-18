import type { Metadata } from "next";
import { Anybody, Figtree, Noto_Sans_Ethiopic } from "next/font/google";
import { LANDING_COPY } from "@/lib/landing-copy";
import "./globals.css";

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
});

const anybody = Anybody({
  variable: "--font-anybody",
  subsets: ["latin"],
  axes: ["wdth"],
});

/**
 * Amharic (Ge'ez script) glyphs, which Figtree and Anybody lack. It sits behind them in the font
 * stacks, and its @font-face covers only the Ethiopic range, so English pages never download it.
 */
const ethiopic = Noto_Sans_Ethiopic({
  variable: "--font-ethiopic",
  subsets: ["ethiopic"],
  axes: ["wdth"],
  preload: false,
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
