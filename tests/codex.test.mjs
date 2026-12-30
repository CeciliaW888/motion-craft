import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveCodex } from "../codex.mjs";

test("Prefer the installed desktop CLI even alongside npm", () => {
  const found = resolveCodex({
    platform: "win32",
    appData: "test",
    query: () => "C:\\Program Files\\WindowsApps\\OpenAI.Codex_1.0\r\n",
    exists: () => true,
  });
  assert.deepEqual(found, {
    command:
      "C:\\Program Files\\WindowsApps\\OpenAI.Codex_1.0\\app\\resources\\codex.exe",
    args: [],
  });
});
test("An npm-only setup still launches the CLI with node", () => {
  const found = resolveCodex({
    platform: "win32",
    appData: "test",
    query: () => {
      throw Error("Unavailable");
    },
    exists: () => true,
  });
  assert.equal(found.command, process.execPath);
  assert.equal(found.args.length, 1);
  assert.match(found.args[0], /codex\.js$/);
});
test("No model or shell is invoked when no installation is found", () => {
  assert.throws(
    () =>
      resolveCodex({ platform: "win32", query: () => "", exists: () => false }),
    /Install Codex/,
  );
});
