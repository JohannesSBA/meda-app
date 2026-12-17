import type { Metadata } from "next";
import { Anybody, Figtree } from "next/font/google";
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

export const metadata: Metadata = {
  title: LANDING_COPY.meta.title,
  description: LANDING_COPY.meta.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${figtree.variable} ${anybody.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-paper font-sans text-ink">{children}</body>
    </html>
  );
}
