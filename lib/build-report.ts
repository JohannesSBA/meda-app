import "server-only";

type Env = Record<string, string | undefined>;

export type BuildResult = {
  exitCode: number;
  durationMs: number;
  /** The last lines the build printed, where the error is when it fails. */
  outputTail: string[];
  /** Short commit hash, when known. */
  commit?: string;
  finishedAt: Date;
};

/** CI runs the build on every push with no inbox to send to; everywhere else, email it. */
export function shouldEmailBuild(env: Env = process.env): boolean {
  return !env.GITHUB_ACTIONS;
}

/** The email for a finished build: success or failure, and the output tail when it failed. */
export function buildReportEmail(result: BuildResult, env: Env = process.env) {
  const ok = result.exitCode === 0;
  const where = env.VERCEL ? `Vercel ${env.VERCEL_ENV ?? ""}`.trim() : "local";
  const seconds = Math.round(result.durationMs / 1000);
  const lines = [
    `The ${where} build ${ok ? "succeeded" : `failed with exit code ${result.exitCode}`} after ${seconds}s.`,
    "",
    `Finished: ${result.finishedAt.toISOString()}`,
    ...(result.commit ? [`Commit: ${result.commit}`] : []),
    ...(env.VERCEL_GIT_COMMIT_REF ? [`Branch: ${env.VERCEL_GIT_COMMIT_REF}`] : []),
    ...(env.VERCEL_URL ? [`Deployment: https://${env.VERCEL_URL}`] : []),
    ...(ok ? [] : ["", "Last lines of the build output:", "", ...result.outputTail]),
  ];
  return {
    subject: `Build ${ok ? "succeeded" : "FAILED"} (${where}${result.commit ? `, ${result.commit}` : ""})`,
    text: lines.join("\n"),
  };
}

/** Keeps only the last `max` lines of a stream of output chunks. */
export function createOutputTail(max = 60) {
  const lines: string[] = [];
  let partial = "";
  return {
    push(chunk: string) {
      const parts = (partial + chunk).split(/\r?\n/);
      partial = parts.pop() ?? "";
      lines.push(...parts);
      if (lines.length > max) lines.splice(0, lines.length - max);
    },
    lines(): string[] {
      const all = partial ? [...lines, partial] : [...lines];
      // Strip terminal colour codes so the email reads cleanly.
      return all.slice(-max).map((line) => line.replace(/\x1b\[[0-9;]*m/g, ""));
    },
  };
}
