import { watch } from "node:fs";
import { createServer } from "node:http";
import { build } from "./build.mjs";
let html = build(),
  timer;
watch("src", { recursive: true }, () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      html = build();
      console.log("Rebuilt index.html");
    } catch (error) {
      console.error(error);
    }
  }, 100);
});
createServer((req, res) => {
  if (!["/", "/index.html"].includes(req.url.split("?")[0]))
    return res.writeHead(404).end();
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(html);
}).listen(Number(process.env.PORT || 8000), "0.0.0.0");
