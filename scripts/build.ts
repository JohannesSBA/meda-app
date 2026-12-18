/**
 * `npm run build`: runs `next build`, then emails whether it succeeded (Mailpit locally,
 * Resend on Vercel) and exits with the build's own exit code. Run by tsx with the
 * react-server condition so the app's `server-only` modules load outside Next.
 */
import { execFileSync, spawn } from "node:child_process";
import { loadEnvConfig } from "@next/env";
import { buildReportEmail, createOutputTail, shouldEmailBuild } from "@/lib/build-report";
import { logger } from "@/lib/errors/logger";
import { notifyOwner } from "@/lib/notify-owner";

function currentCommit(): string | undefined {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7);
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim() || undefined;
  } catch {
    return undefined;
  }
}

async function main() {
  // Read .env, .env.production, .env.local the way `next build` does, so the email settings
  // there (EMAIL_PROVIDER, MAILPIT_URL, ERROR_ALERT_EMAIL_TO, ...) apply to the build email too.
  loadEnvConfig(process.cwd(), false);
  const started = Date.now();
  const tail = createOutputTail();
  const child = spawn("next", ["build", ...process.argv.slice(2)], {
    stdio: ["inherit", "pipe", "pipe"],
    shell: process.platform === "win32",
    env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? "1" },
  });
  child.stdout.on("data", (chunk: Buffer) => {
    process.stdout.write(chunk);
    tail.push(chunk.toString());
  });
  child.stderr.on("data", (chunk: Buffer) => {
    process.stderr.write(chunk);
    tail.push(chunk.toString());
  });
  const exitCode = await new Promise<number>((resolve) => {
    child.on("error", (error) => {
      tail.push(`Could not run next build: ${error.message}\n`);
      resolve(1);
    });
    child.on("close", (code) => resolve(code ?? 1));
  });

  if (shouldEmailBuild()) {
    const email = buildReportEmail({
      exitCode,
      durationMs: Date.now() - started,
      outputTail: tail.lines(),
      commit: currentCommit(),
      finishedAt: new Date(),
    });
    const result = await notifyOwner(email, { logger });
    logger.info("build.finished", { exitCode, email: result });
  }
  process.exit(exitCode);
}

void main();
