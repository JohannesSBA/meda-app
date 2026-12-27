import { LANDING_COPY } from "@/lib/landing-copy";

/** The people on the left half and the middle of the logo. The right half is the left one mirrored. */
const PEOPLE = {
  top: { x: 41.1, y: 7.52, body: "M31.78 10.22C32.42 11.61 32.95 13.06 33.99 14.26C37.75 18.59 44.63 18.54 48.31 14.14C49.28 12.98 49.83 11.64 50.36 10.25C52.01 10.69 53.51 11.58 54.74 12.79C56.04 14.06 56.94 15.68 57.15 17.50C57.84 23.40 49.94 34.51 47.40 27.90C46.74 26.18 47.12 24.24 47.14 22.48C42.73 23.77 39.44 23.68 35.03 22.49C35.12 24.29 35.48 26.31 34.74 28.05C34.14 29.47 32.75 30.23 31.27 29.62C27.10 27.92 19.51 14.36 31.78 10.22Z" },
  upperSide: { x: 7.57, y: 27.14, body: "M22.05 33.92C20.37 37.97 18.55 40.05 15.31 42.90C16.43 43.67 17.83 44.27 18.79 45.32C19.50 46.10 19.95 47.16 19.56 48.20C18.02 52.30 2.99 50.66 1.92 41.97C1.65 39.75 2.36 37.45 3.60 35.63C12.52 38.95 19.60 31.14 15.96 23.06C24.15 17.35 35.41 38.14 22.05 33.92Z" },
  lowerSide: { x: 7.57, y: 70.98, body: "M24.34 65.95C26.11 64.48 28.95 61.78 31.49 63.00C32.54 63.50 32.92 64.58 32.86 65.69C32.60 70.43 21.66 84.85 15.19 76.16C15.89 74.98 16.54 73.83 16.83 72.47C18.38 65.10 11.11 59.38 3.72 62.35C2.72 60.82 2.42 59.02 2.91 57.22C5.25 48.82 18.14 50.26 22.68 60.03C23.57 61.94 23.83 64.00 24.34 65.95Z" },
  bottom: { x: 41.1, y: 89.03, body: "M50.51 87.92C50.10 86.42 49.72 84.94 48.83 83.61C45.18 78.16 36.89 78.22 33.31 83.71C32.46 85.02 32.09 86.46 31.69 87.92C29.40 87.64 27.39 86.15 26.55 83.96C23.33 75.52 41.05 65.25 52.36 75.33C53.99 76.78 55.52 78.70 55.93 80.90C56.57 84.36 53.86 87.51 50.51 87.92Z" },
};

const MIRROR = "matrix(-1 0 0 1 82.2 0)";

function Person({ at, ...rest }: { at: keyof typeof PEOPLE; transform?: string; className?: string }) {
  const { x, y, body } = PEOPLE[at];
  return (
    <g {...rest}>
      <circle cx={x} cy={y} r={7.33} />
      <path d={body} />
    </g>
  );
}

/** Meda's logo: six people around a circle, one of them in clay. app/icon.svg draws the same shapes. */
function BrandMark() {
  return (
    <svg viewBox="0 0 82.2 96.4" aria-hidden="true" className="h-[1.2em] w-auto shrink-0 fill-mark">
      <Person at="top" />
      <Person at="upperSide" />
      <Person at="lowerSide" />
      <Person at="bottom" />
      <Person at="lowerSide" transform={MIRROR} />
      <Person at="upperSide" transform={MIRROR} className="fill-clay" />
    </svg>
  );
}

type BrandProps = {
  /** For crowded headers: phones show the logo alone, and the name is still there for screen readers. */
  compact?: boolean;
};

/** The logo and Meda's name, sized by the text around them. */
export function Brand({ compact = false }: BrandProps) {
  return (
    <span className="flex shrink-0 items-center gap-[0.3em]">
      <BrandMark />
      {/* Lowered a touch: the middle of the capital M belongs level with the middle of the logo. */}
      <span className={compact ? "max-md:sr-only md:translate-y-[0.07em]" : "translate-y-[0.07em]"}>{LANDING_COPY.brand}</span>
    </span>
  );
}
