/**
 * `npm run dev:auth-emails`: while it runs, Neon Auth's dev branch sends sign-up codes and
 * password reset emails to this app (through a cloudflared tunnel), which emails them to
 * Mailpit. Ctrl+C turns the webhook off again, so Neon goes back to its own emails.
 *
 * Needs: `brew install cloudflared`, `npm run dev` running, and NEON_API_KEY,
 * NEON_PROJECT_ID and NEON_DEV_BRANCH_ID in .env. Set AUTH_EMAILS_PUBLIC_URL to use a tunnel
 * you run yourself (for example an ngrok static domain) instead of cloudflared.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { loadEnvConfig } from "@next/env";
import {
  createNeonWebhookClient,
  findTunnelUrl,
  readNeonWebhookSettings,
  retry,
  WEBHOOK_PATH,
} from "@/lib/dev/neon-auth-webhooks";

loadEnvConfig(process.cwd());

function startCloudflared(port: string): Promise<{ url: string; child: ChildProcess }> {
  return new Promise((resolve, reject) => {
    const child = spawn("cloudflared", ["tunnel", "--no-autoupdate", "--url", `http://localhost:${port}`], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    const onData = (chunk: Buffer) => {
      output += chunk.toString();
      const url = findTunnelUrl(output);
      if (url) resolve({ url, child });
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("error", (error) =>
      reject(new Error(`Could not start cloudflared (${error.message}). Install it with: brew install cloudflared`)),
    );
    child.on("exit", (code) => reject(new Error(`cloudflared exited with code ${code}:\n${output.slice(-2000)}`)));
  });
}

async function main() {
  const neon = createNeonWebhookClient(readNeonWebhookSettings(process.env));
  const branchName = await neon.assertDevBranch();
  const port = process.env.PORT || "3000";

  let child: ChildProcess | undefined;
  let url = process.env.AUTH_EMAILS_PUBLIC_URL?.trim();
  if (!url) {
    console.log("Starting a cloudflared tunnel to localhost:%s…", port);
    ({ url, child } = await startCloudflared(port));
  }

  let stopping = false;
  const stop = async (code: number) => {
    if (stopping) return;
    stopping = true;
    console.log("\nTurning the webhook off; Neon goes back to sending its own emails…");
    try {
      await neon.disable();
    } catch (error) {
      console.error(`Could not turn the webhook off: ${(error as Error).message}`);
      console.error("Turn it off in the Neon Console: Branches > dev > Auth > Webhooks.");
      code = 1;
    }
    child?.kill();
    process.exit(code);
  };
  process.on("SIGINT", () => void stop(0));
  process.on("SIGTERM", () => void stop(0));
  child?.on("exit", () => void stop(1));
  // With a tunnel you run yourself there is no child process holding the event loop open, and
  // signal listeners alone don't, so keep the process alive until Ctrl+C runs the cleanup.
  if (!child) setInterval(() => {}, 1 << 30);

  console.log("Pointing Neon branch %s at %s%s…", branchName, url, WEBHOOK_PATH);
  try {
    await retry(() => neon.enable(url));
  } catch (error) {
    console.error((error as Error).message);
    await stop(1);
    return;
  }
  console.log(
    "\nReady. Sign-up codes and password reset emails now arrive in Mailpit (http://localhost:8025)." +
      "\nKeep `npm run dev` running on port %s. Press Ctrl+C to stop.",
    port,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
