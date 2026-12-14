import { buildSync } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync(file, "utf8");
export function build(check = false) {
  const source = buildSync({
    entryPoints: ["src/main.ts"],
    bundle: true,
    loader: {
      ".jpg": "dataurl",
      ".frag": "text",
      ".vert": "text",
      ".glsl": "text",
    },
    format: "iife",
    globalName: "Clearwater",
    write: false,
    target: "es2020",
  }).outputFiles[0].text;
  const html = read("src/template.html")
    .replace(
      "<!-- STYLES -->",
      () => `<style>\n${read("src/ui/styles.css")}</style>`,
    )
    .replace("<!-- CONTROLS -->", () => read("src/ui/controls.html"))
    .replace("<!-- APPLICATION -->", () => `<script>\n${source}</script>`);
  if (check) {
    if (read("index.html") !== html)
      throw Error("Run npm run build to refresh index.html");
  } else writeFileSync("index.html", html);
  return html;
}
