import { Suspense, type ReactNode } from "react";

type ScreenProps = {
  /** Above the title: the way back, or a switch between screens that belong together. */
  above?: ReactNode;
  /** Left out where the title comes with what the screen loads. */
  title?: string;
  intro?: string;
  loading: string;
  children: ReactNode;
};

/** The frame of every workspace page: its title, then what it loads. */
export function Screen({ above, title, intro, loading, children }: ScreenProps) {
  return (
    <main className="grid w-full flex-1 content-start gap-6 px-4 py-8 md:gap-8 md:px-0 md:py-12">
      {above}
      {title ? (
        <div className="grid gap-2">
          <h1 className="font-title text-4xl md:text-5xl">{title}</h1>
          {intro ? <p className="max-w-prose text-lg text-muted">{intro}</p> : null}
        </div>
      ) : null}
      <Suspense fallback={<LoadingRows label={loading} />}>{children}</Suspense>
    </main>
  );
}

export function LoadingRows({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-3">
      {[0, 1, 2].map((row) => (
        <span key={row} className="h-20 animate-pulse rounded-md bg-rule/60 motion-reduce:animate-none" />
      ))}
    </div>
  );
}
