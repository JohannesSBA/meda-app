import { globSync, readFileSync } from "node:fs";

export type ActionSource = { file: string; name: string; source: string };

/**
 * Every Server Action and `route.ts` handler, each with its own source, for the tests that check
 * each one has a guard. Reading them one by one stops a guarded one from covering for the next.
 */
export function readActions(kind: "actions" | "routes"): ActionSource[] {
  const files = globSync(kind === "routes" ? ["app/**/route.ts"] : ["app/**/*.ts", "lib/**/*.ts"]).filter((file) => !file.endsWith(".test.ts"));
  return files.flatMap((file) => {
    const source = readFileSync(file, "utf8");
    if (kind === "actions" && !/^"use server";/m.test(source)) return [];
    const starts = [...source.matchAll(/^export (?:const|async function) (\w+)/gm)];
    return starts.map((match, index) => ({ file, name: match[1], source: source.slice(match.index, starts[index + 1]?.index) }));
  });
}
