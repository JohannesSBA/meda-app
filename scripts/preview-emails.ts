/** `npm run emails:preview`: sends every email, with made-up data, to the local Mailpit. */
import { loadEnvConfig } from "@next/env";
import { sendSamples } from "@/lib/email/preview";

async function main() {
  loadEnvConfig(process.cwd());
  const { count, inbox } = await sendSamples();
  console.info(`Sent ${count} emails. Open ${inbox} to see them.`);
}

void main();
