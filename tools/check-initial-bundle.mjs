import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const clientDist = join(import.meta.dirname, "..", "apps", "client", "dist");
const indexHtml = readFileSync(join(clientDist, "index.html"), "utf8");
const budgetBytes = Number.parseInt(
  process.env.DOCMOST_INITIAL_BUNDLE_BUDGET_BYTES ?? "512000",
  10,
);

if (!Number.isSafeInteger(budgetBytes) || budgetBytes <= 0) {
  throw new Error(
    "DOCMOST_INITIAL_BUNDLE_BUDGET_BYTES must be a positive integer",
  );
}

const initialAssets = [
  ...indexHtml.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g),
].map((match) => match[1]);

if (initialAssets.length === 0) {
  throw new Error(
    "No initial JavaScript or CSS assets were found in the built index",
  );
}

let compressedBytes = 0;
for (const asset of new Set(initialAssets)) {
  compressedBytes += gzipSync(readFileSync(join(clientDist, asset)), {
    level: 6,
  }).byteLength;
}

console.log(
  `Docmost initial bundle: ${compressedBytes} gzip bytes across ${new Set(initialAssets).size} assets (budget ${budgetBytes})`,
);

if (compressedBytes > budgetBytes) {
  throw new Error(
    `Docmost initial bundle exceeds budget by ${compressedBytes - budgetBytes} gzip bytes`,
  );
}
