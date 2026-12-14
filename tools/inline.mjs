import { readFileSync, writeFileSync } from "node:fs";
const html = readFileSync("index.html", "utf8");
const source = readFileSync("src/options.js", "utf8")
  .replace("export function", "function")
  .trim();
const block = /\/\/ BEGIN options\n[\s\S]*?\/\/ END options/;
if (!block.test(html)) throw Error("Missing options block");
const updated = html.replace(
  block,
  () => `// BEGIN options\n${source}\n// END options`,
);
if (process.argv.includes("--check")) {
  if (html !== updated) throw Error("Run npm run build to refresh index.html");
} else writeFileSync("index.html", updated);
