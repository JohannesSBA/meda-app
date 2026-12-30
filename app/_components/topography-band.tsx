"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

// WebGL contour lines from React Bits. Loaded only when the band nears the screen, so the page's
// first load never pays for it (AGENTS.md §10, Phones).
const Topography = dynamic(() => import("@/components/react-bits/topography"), { ssr: false });

const DARK = "(prefers-color-scheme: dark)";

type Look = { color: string; isLight: boolean };

/** The line color comes from the theme's tokens (app/globals.css), light or dark. */
function readLook(): Look {
  const isLight = !window.matchMedia(DARK).matches;
  const color = getComputedStyle(document.documentElement).getPropertyValue(isLight ? "--pitch" : "--chalk").trim();
  return { color, isLight };
}

function canDraw(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (connection?.saveData) return false;
  return typeof IntersectionObserver !== "undefined" && typeof WebGL2RenderingContext !== "undefined";
}

/**
 * A slowly moving contour map with dots on it: places across a city, each with something on. Pure
 * decoration, hidden from screen readers. Phones don't show it, so they never download it either;
 * data-saver mode and browsers without WebGL 2 keep the plain band.
 */
export function TopographyBand() {
  const frame = useRef<HTMLDivElement>(null);
  const [look, setLook] = useState<Look | null>(null);

  useEffect(() => {
    const element = frame.current;
    if (!element || !canDraw()) return;
    const scheme = window.matchMedia(DARK);
    const onScheme = () => setLook(readLook());
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        setLook(readLook());
        scheme.addEventListener("change", onScheme);
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      scheme.removeEventListener("change", onScheme);
    };
  }, []);

  return (
    <div ref={frame} aria-hidden="true" data-testid="topography-band" className="hidden h-72 w-full bg-pitch/5 md:block">
      {look ? (
        <Topography
          key={look.color}
          color={look.color}
          lightMode={look.isLight}
          opacity={look.isLight ? 0.9 : 0.55}
          glow={0}
          markers="dots"
          lineCount={18}
          speed={0.12}
          morph={0.1}
          mouseInteraction={false}
          clickEffect="none"
          dpr={1.5}
        />
      ) : null}
    </div>
  );
}
