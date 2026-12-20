import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "./build.mjs";
import { preview } from "./rebuild.mjs";

test("clean builds reproduce the committed output, including after an invalid edit", () => {
  const root = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "clearwater-"));
  try {
    const expected = readFileSync("index.html", "utf8");
    cpSync("src", join(dir, "src"), { recursive: true });
    cpSync("tsconfig.json", join(dir, "tsconfig.json"));
    process.chdir(dir);
    const errors = [];
    const page = preview(build, (e) => errors.push(e));
    assert.equal(page.html, expected);
    assert.equal(build(true), expected);
    const template = readFileSync("src/template.html", "utf8");
    writeFileSync(
      "src/template.html",
      template.replace("<!-- APPLICATION -->", ""),
    );
    assert.equal(page.refresh(), false);
    assert.match(errors[0].message, /APPLICATION/);
    assert.equal(page.html, expected);
    assert.equal(readFileSync("index.html", "utf8"), expected);
    writeFileSync(
      "src/template.html",
      template.replace("<title>", "<title>Preview "),
    );
    assert.equal(page.refresh(), true);
    assert.match(page.html, /<title>Preview /);
    const worker = readFileSync("src/workerEntry.ts", "utf8");
    writeFileSync("src/workerEntry.ts", worker + '\nimport "./ui/actions";');
    assert.throws(
      () => build(),
      /Worker dependency on main thread: src\/ui\/(?:configuration|actions)/,
    );
  } finally {
    process.chdir(root);
    rmSync(dir, { recursive: true, force: true });
  }
});
