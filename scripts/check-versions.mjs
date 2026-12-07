/**
 * Fail the build when Next.js is below 16.5.0 or sharp is below 0.35.5.
 * The Next.js floor includes the 16.5.0 security fixes.
 */
import { readFileSync } from "node:fs";

const MINIMUMS = {
  next: "16.5.0",
  sharp: "0.35.5",
};

function compare(left, right) {
  const a = left.split(".").map((part) => Number(part));
  const b = right.split(".").map((part) => Number(part));
  for (let i = 0; i < 3; i += 1) {
    const delta = (a[i] || 0) - (b[i] || 0);
    if (delta !== 0) return delta;
  }
  return 0;
}

const lock = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url), "utf8"));
const packages = lock.packages ?? {};
let failed = false;

for (const [name, minimum] of Object.entries(MINIMUMS)) {
  const installed = packages[`node_modules/${name}`]?.version;
  if (!installed) {
    console.error(`${name} is missing from package-lock.json`);
    failed = true;
    continue;
  }
  if (compare(installed, minimum) < 0) {
    console.error(`${name}@${installed} is below the required ${minimum}`);
    failed = true;
    continue;
  }
  console.log(`${name}@${installed} ok (>= ${minimum})`);
}

if (failed) process.exit(1);
