import type { Metadata } from "next";
import localFont from "next/font/local";
import { LANDING_COPY } from "@/lib/landing-copy";
import "./globals.css";

/** The fonts carry only the weights and widths Meda draws, so they stay light on slow connections (app/fonts/README.md). */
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
  weight: "560",
  style: "normal",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "75%" }],
});

/** Amharic (Ge'ez script) glyphs, which Figtree and Anybody lack. Loaded only when a page shows Amharic. */
const ethiopic = localFont({
  src: "./fonts/noto-sans-ethiopic.woff2",
  variable: "--font-ethiopic",
  weight: "400 700",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0300-036F, U+1200-137F, U+200C-200D" }],
});

/** The Ethiopic letters Amharic doesn't use, for names and titles people write in other languages. */
const ethiopicExtended = localFont({
  src: "./fonts/noto-sans-ethiopic-extended.woff2",
  variable: "--font-ethiopic-extended",
  weight: "400 700",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+1380-139F, U+2D80-2DDF, U+AB00-AB2F, U+1E7E0-1E7FF" }],
});

/** Only the letters of "አማርኛ", so the language button on an English page doesn't fetch the whole Amharic font. */
const languageNames = localFont({
  src: "./fonts/language-names.woff2",
  variable: "--font-language-names",
  weight: "600",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+121B, U+122D, U+129B, U+12A0" }],
});

const FONTS = [figtree, anybody, ethiopic, ethiopicExtended, languageNames].map((font) => font.variable).join(" ");

export const metadata: Metadata = {
  title: LANDING_COPY.meta.title,
  description: LANDING_COPY.meta.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${FONTS} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-paper font-sans text-ink">{children}</body>
    </html>
  );
}
