import { LANDING_COPY } from "@/lib/landing-copy";

const WIDTH = 1600;
const HEIGHT = 680;
const STRIPES = 12;
const MARGIN = 70;

// Player positions on the pitch, as [x, y] in viewBox units. Two sides of five.
const HOME: ReadonlyArray<readonly [number, number]> = [
  [180, 340], [430, 210], [470, 470], [690, 300], [760, 520],
];
const AWAY: ReadonlyArray<readonly [number, number]> = [
  [1420, 340], [1150, 240], [1120, 450], [900, 380], [860, 170],
];

/** A football pitch seen from above: the kind of place most Meda events happen. */
export function PitchScene() {
  const stripeWidth = WIDTH / STRIPES;
  const fieldW = WIDTH - MARGIN * 2;
  const fieldH = HEIGHT - MARGIN * 2;
  const midX = WIDTH / 2;
  const midY = HEIGHT / 2;
  const boxW = 230;
  const boxH = 380;

  return (
    <figure className="grid gap-5">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="xMidYMid slice"
        className="h-[clamp(15rem,42vw,42rem)] w-full"
        aria-hidden="true"
        focusable="false"
      >
        <rect width={WIDTH} height={HEIGHT} className="fill-pitch" />
        {Array.from({ length: STRIPES }, (_, i) =>
          i % 2 === 1 ? (
            <rect
              key={i}
              x={i * stripeWidth}
              width={stripeWidth}
              height={HEIGHT}
              className="fill-pitch-deep"
            />
          ) : null,
        )}
        <g className="fill-none stroke-chalk" strokeWidth={5} opacity={0.9}>
          <rect x={MARGIN} y={MARGIN} width={fieldW} height={fieldH} />
          <line x1={midX} y1={MARGIN} x2={midX} y2={HEIGHT - MARGIN} />
          <circle cx={midX} cy={midY} r={92} />
          <rect x={MARGIN} y={midY - boxH / 2} width={boxW} height={boxH} />
          <rect x={WIDTH - MARGIN - boxW} y={midY - boxH / 2} width={boxW} height={boxH} />
          <rect x={MARGIN} y={midY - 90} width={80} height={180} />
          <rect x={WIDTH - MARGIN - 80} y={midY - 90} width={80} height={180} />
        </g>
        <circle cx={midX} cy={midY} r={7} className="fill-chalk" />
        {HOME.map(([x, y]) => (
          <circle key={`h-${x}-${y}`} cx={x} cy={y} r={15} className="fill-clay" />
        ))}
        {AWAY.map(([x, y]) => (
          <circle key={`a-${x}-${y}`} cx={x} cy={y} r={15} className="fill-chalk" />
        ))}
        <circle cx={812} cy={318} r={8} className="fill-ink stroke-chalk" strokeWidth={3} />
      </svg>
      <figcaption className="max-w-[45ch] px-[clamp(1.25rem,4vw,6rem)] text-lg leading-snug md:ml-[16.66%] md:text-xl">
        {LANDING_COPY.scene.caption}
      </figcaption>
    </figure>
  );
}
