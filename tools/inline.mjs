import { buildSync } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
const html = readFileSync("index.html", "utf8");
const source = buildSync({
  entryPoints: ["src/index.ts"],
  bundle: true,
  loader: { ".frag": "text", ".vert": "text", ".glsl": "text" },
  format: "iife",
  globalName: "Clearwater",
  write: false,
  target: "es2020",
}).outputFiles[0].text.trim();
const block = /\/\/ BEGIN modules\n[\s\S]*?\/\/ END modules/;
if (!block.test(html)) throw Error("Missing modules block");
const updated = html.replace(
  block,
  () => `// BEGIN modules\n${source}\n// END modules`,
);
if (process.argv.includes("--check")) {
  if (html !== updated) throw Error("Run npm run build to refresh index.html");
} else writeFileSync("index.html", updated);
