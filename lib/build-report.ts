import "server-only";
import type { OwnerNotice } from "@/lib/email/owner-email";

export type BuildResult = {
  exitCode: number;
  durationMs: number;
  /** The last lines the build printed, where the error is when it fails. */
  outputTail: string[];
  /** Short commit hash, when known. */
  commit?: string;
  finishedAt: Date;
};

/** What the owner is told about a finished build: success or failure, and the output tail when it failed. */
export function buildNotice({ exitCode, durationMs, outputTail, commit, finishedAt }: BuildResult): OwnerNotice {
  const ok = exitCode === 0;
  return {
    status: ok ? "info" : "failed",
    subject: `Build ${ok ? "succeeded" : "FAILED"}${commit ? ` (${commit})` : ""}`,
    text: `The build ${ok ? "succeeded" : `failed with exit code ${exitCode}`} after ${Math.round(durationMs / 1000)}s.`,
    facts: [{ label: "Finished", value: finishedAt.toISOString() }, ...(commit ? [{ label: "Commit", value: commit }] : [])],
    ...(ok ? {} : { logs: [{ label: "Last lines of the build output", text: outputTail.join("\n") }] }),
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
