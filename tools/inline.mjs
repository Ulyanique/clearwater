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
const controls = readFileSync("src/ui/controls.html", "utf8").trim();
const styles = readFileSync("src/ui/styles.css", "utf8").trim();
const updated = html
  .replace(/<style>[\s\S]*?<\/style>/, () => `<style>\n${styles}\n</style>`)
  .replace(/<details id="scene"[\s\S]*?<script>/, () => `${controls}\n<script>`)
  .replace(block, () => `// BEGIN modules\n${source}\n// END modules`);
if (process.argv.includes("--check")) {
  if (html !== updated) throw Error("Run npm run build to refresh index.html");
} else writeFileSync("index.html", updated);
