#!/usr/bin/env node
// Copies a checkpoint's files over lib/ so nobody gets left behind.
//   npm run solution -- 0   → starting point (.env)
//   npm run solution -- 1   → Part 1 (1Claw vault)
//   npm run solution -- 2   → Part 2 (vault + Shroud)

import { cpSync, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const checkpoints = {
  0: ["solutions/part-0-start"],
  1: ["solutions/part-0-start", "solutions/part-1-vault"],
  2: ["solutions/part-0-start", "solutions/part-1-vault", "solutions/part-2-shroud"],
};

const layers = checkpoints[process.argv[2]];
if (!layers) {
  console.error("Usage: npm run solution -- <0|1|2>");
  process.exit(1);
}

for (const layer of layers) {
  const from = join(root, layer, "lib");
  if (!existsSync(from)) continue;
  cpSync(from, join(root, "lib"), { recursive: true });
  for (const file of readdirSync(from)) console.log(`  lib/${file}  ←  ${layer}`);
}
console.log(`\nCheckpoint ${process.argv[2]} applied. Restart the dev server if it is running.`);
