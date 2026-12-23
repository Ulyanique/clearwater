import { buildSync } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync(file, "utf8");
export function build(check = false) {
  const bundle = (entry = "src/main.ts") => {
    const result = buildSync({
      metafile: true,
      absWorkingDir: process.cwd(),
      entryPoints: [entry],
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
    });
    if (entry === "src/workerEntry.ts") {
      for (const path of Object.keys(result.metafile.inputs)) {
        if (
          /^src\/(ui\/|audio\/|input\.ts$|app\/(application|workerClient)\.ts$)/.test(
            path,
          )
        )
          throw Error(`Worker dependency on main thread: ${path}`);
      }
    }
    return result.outputFiles[0].text;
  };
  const source = bundle();
  const worker = bundle("src/workerEntry.ts").replaceAll(
    "</script",
    "<\\/script",
  );
  const template = read("src/template.html");
  for (const key of ["STYLES", "CONTROLS", "APPLICATION"]) {
    if (template.split(`<!-- ${key} -->`).length !== 2)
      throw Error(`Expected exactly one ${key} slot`);
  }
  const html = template
    .replace(
      "<!-- STYLES -->",
      () => `<style>\n${read("src/ui/styles.css")}</style>`,
    )
    .replace("<!-- CONTROLS -->", () => read("src/ui/controls.html"))
    .replace(
      "<!-- APPLICATION -->",
      () =>
        `<script type="text/plain" id="workerSource">${worker}</script><script>\n${source}</script>`,
    );
  if (check) {
    if (read("index.html") !== html)
      throw Error("Run npm run build to refresh index.html");
  } else writeFileSync("index.html", html);
  return html;
}
