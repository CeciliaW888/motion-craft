import { chromium } from "playwright-core";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { browserPath } from "../upstream/skills/oil-video/kit/_internal/chrome-muted.mjs";
import { compile } from "../app/scene.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "motioncraft-check-"));
const port = process.env.TEST_PORT || "17437",
  origin = "http://127.0.0.1:" + port;
const demo = path.join(tmp, "ontology");
fs.mkdirSync(demo);
for (const f of ["scene.json", "voice.wav", "board.json", "cues.json"])
  fs.copyFileSync(
    path.join(root, "projects", "ontology", f),
    path.join(demo, f),
  );
const read = (f) => fs.readFileSync(path.join(demo, f), "utf8");
const original = ["scene.json", "board.json", "cues.json"].map(read);
const child = spawn(process.execPath, ["server.mjs"], {
  cwd: root,
  windowsHide: true,
  env: {
    ...process.env,
    PORT: port,
    MOTIONCRAFT_PROJECTS: tmp,
    MOTIONCRAFT_DISABLE_AGENT: "1",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(() => {
      throw Error("Server failed");
    }),
  ]);
  assert.deepEqual(
    ["scene.json", "board.json", "cues.json"].map(read),
    original,
  );
  assert.equal(
    (await fetch(origin + "/api/new", { method: "POST" })).status,
    403,
  );
  browser = await chromium.launch({
    executablePath: browserPath(),
    headless: true,
    chromiumSandbox: true,
  });
  const page = await browser.newPage({
    viewport: { width: 1494, height: 815 },
  });
  page.setDefaultTimeout(6500);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  page.on("dialog", (d) => d.accept());
  await page.goto(origin + "/?project=ontology");
  const $ = (s) => page.locator(s);
  const shot = async (name) => {
    if (process.env.QA_PICTURES) {
      fs.mkdirSync("test-results", { recursive: true });
      await page.screenshot({ path: "test-results/" + name + ".png" });
    }
  };
  await $("#designStage [data-object=dana]").waitFor();
  const rev = JSON.parse(original[0]).revision;
  await $("#designStage [data-object=dana]").click();
  assert.equal(await $("#scope").inputValue(), "object");
  assert.match(await $("#saveStatus").innerText(), /Saved/);
  assert.ok(await $("#undo").isDisabled());
  await $("#seek").press("End");
  await page.waitForFunction(
    () => document.querySelector("#stageLabel").textContent === "SCENE 04",
  );
  assert.equal(await $("#scope").inputValue(), "scene");
  await $("#request").fill("Change a layer");
  const brief = page.waitForRequest((r) =>
    r.url().endsWith("/api/agent/brief"),
  );
  await $("#briefBtn").click();
  assert.deepEqual((await brief).postDataJSON().scope, {
    kind: "scene",
    sceneId: "s4",
  });
  await $("#seek").press("Home");
  await $("#layers [data-layer=dana] b").click();
  await $("[data-field=text]").fill("Aster");
  await $("[data-field=text]").press("Tab");
  await page.waitForFunction(
    (r) =>
      document.querySelector("#saveStatus").textContent.endsWith("r" + (r + 1)),
    rev,
  );
  await page
    .frameLocator("#previewFrame")
    .locator("[data-object=dana]")
    .getByText("Aster")
    .waitFor({ state: "attached" });
  assert.deepEqual(["board.json", "cues.json"].map(read), original.slice(1));
  await $("#historyBtn").click();
  await $('[data-rev="' + rev + '"]').click();
  await $("#designStage [data-object=dana]")
    .getByText("Dana", { exact: true })
    .waitFor();
  console.log("PASS startup, scope, first seek, autosave refresh, recovery");
  await shot("editor");
  // Intercept at browser level. The test server also disables the actual CLI.
  await $("#layers [data-layer=dana] b").click();
  await page.route("**/api/agent", (route) =>
    route.fulfill({ json: { id: "mock", kind: "agent", status: "running" } }),
  );
  await page.route("**/api/job?id=mock", (route) =>
    route.fulfill({
      json: {
        id: "mock",
        project: "ontology",
        kind: "agent",
        revision: rev + 2,
        status: "complete",
        summary: "Mock layer edit",
        scope: { kind: "object", sceneId: "s1", objectId: "dana" },
        changes: [
          {
            kind: "edit",
            sceneId: "s1",
            objectId: "dana",
            values: { text: "Aster" },
          },
          {
            kind: "edit",
            sceneId: "s1",
            objectId: "dana",
            values: { color: "#cc4411" },
          },
        ],
      },
    }),
  );
  await $("#request").fill("Rename this layer");
  await $("#agentBtn").click();
  await $('[data-op="1"]').uncheck();
  await $("#compare").click();
  await page
    .frameLocator("iframe[title=After]")
    .locator("[data-object=dana]")
    .getByText("Aster")
    .waitFor({ state: "attached" });
  await $("#doneCompare").click();
  await $("#applyProposal").click();
  await $("#designStage [data-object=dana]").getByText("Aster").waitFor();
  assert.notEqual(await $("[data-field=color]").inputValue(), "#cc4411");
  await $("#undo").click();
  await $("#designStage [data-object=dana]")
    .getByText("Dana", { exact: true })
    .waitFor();
  console.log("PASS simulated agent comparison, partial apply and undo");
  await $("#examples").selectOption("type");
  await $("#designStage [data-object=line1]").waitFor();
  await $("#layers [data-layer=line1] b").click();
  await $("[data-key-field=time]").fill("2");
  await $("[data-key-field=dy]").fill("64");
  await $("#setKey").click();
  await $('[data-point="2"][data-layer-id=line1]').waitFor();
  await $("#undo").click();
  assert.equal(await $('[data-point="2"][data-layer-id=line1]').count(), 0);
  await $("#redo").click();
  await $('[data-point="2"][data-layer-id=line1]').waitFor();
  await shot("keys");
  await $("#linkCopy").click();
  await $("[data-field=text]").fill("SHAPE");
  await $("[data-field=text]").press("Tab");
  await $("#publish").click();
  assert.equal(
    await $("#designStage").getByText("SHAPE", { exact: true }).count(),
    2,
  );
  await $("#undo").click();
  await $("#undo").click();
  await $("#undo").click();
  console.log("PASS keyframes, undo, redo and linked layers");
  const session = (await (await fetch(origin + "/api/session")).json()).token;
  async function post(route, body) {
    const res = await fetch(origin + route, {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "X-Studio-Token": session,
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error);
    return data;
  }
  for (const kind of ["type", "product", "data"]) {
    const last = await $("#projects").inputValue();
    await $("#examples").selectOption(kind);
    await page.waitForFunction(
      (last) => document.querySelector("#projects").value !== last,
      last,
    );
    const target = { type: "line2", product: "phone", data: "bar4" }[kind];
    await $("#designStage [data-object=" + target + "]").waitFor({
      state: "attached",
    });
    await $("#seek").press("End");
    const frame = page.frameLocator("#previewFrame");
    await frame
      .locator("[data-object=" + target + "]")
      .waitFor({ state: "attached" });
    await page
      .waitForFunction(
        () =>
          document.querySelector("#previewFrame").contentWindow.__studioTime >
          4.9,
      )
      .catch(async (e) => {
        console.log(
          kind,
          await page.evaluate(() => [
            document.querySelector("#status").innerText,
            document.querySelector("#timeLabel").innerText,
            document.querySelector("#previewFrame").contentWindow.__studioTime,
            document.querySelector("#projects").value,
          ]),
        );
        throw e;
      });
    await shot(kind);
    const project = await $("#projects").inputValue();
    const p = JSON.parse(
      fs.readFileSync(path.join(tmp, project, "scene.json")),
    );
    const html = await (
      await fetch(origin + "/render/" + project + "/index.html")
    ).text();
    assert.equal(html, compile(p));
    if (process.env.QA_EXPORT !== "full" && kind !== "product") continue;
    if (kind === "product") {
      const duration = process.env.QA_EXPORT === "full" ? 5 : 0.75;
      const audio = execFileSync("ffmpeg", [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "anullsrc=r=48000:cl=mono",
        "-t",
        String(duration),
        "-f",
        "wav",
        "pipe:1",
      ]);
      await post("/api/voice", {
        id: project,
        revision: p.revision,
        data: audio.toString("base64"),
      });
      await page.goto(origin + "/?project=" + project);
      await $("#designStage [data-object=phone]").waitFor({
        state: "attached",
      });
      if (duration < 5) {
        await $('[data-field="scene.duration"]').fill(String(duration));
        await $('[data-field="scene.duration"]').press("Tab");
      }
    }
    const req = page.waitForResponse((r) => r.url().endsWith("/api/export"));
    await $("#exportBtn").click();
    const j = await (await req).json();
    assert.ok(j.id, JSON.stringify(j));
    const until = Date.now() + 145000;
    let result;
    do {
      await new Promise((r) => setTimeout(r, 350));
      result = await (await fetch(origin + "/api/job?id=" + j.id)).json();
    } while (result.status === "running" && Date.now() < until);
    assert.equal(result.status, "complete", result.log);
    const file = path.join(tmp, project, "out", path.basename(result.url));
    const { streams } = JSON.parse(
      execFileSync("ffprobe", [
        "-v",
        "error",
        "-show_streams",
        "-of",
        "json",
        file,
      ]),
    );
    assert.equal(
      streams[0].nb_frames,
      kind === "product" && process.env.QA_EXPORT !== "full" ? "18" : "120",
    );
    assert.equal(
      [streams[0].width, streams[0].height].join("x"),
      { product: "720x1280", type: "1280x720", data: "720x720" }[kind],
    );
    if (kind === "product")
      assert.ok(Math.abs(streams[0].duration - streams[1].duration) < 0.045);
    console.log(
      "PASS MP4",
      kind,
      streams[0].width,
      streams[0].height,
      streams[0].nb_frames,
    );
    await $("#closeLog").click();
    if (process.env.QA_EXPORT === "full") {
      fs.mkdirSync("test-results", { recursive: true });
      fs.copyFileSync(file, "test-results/" + kind + ".mp4");
    }
  }
  if (process.env.QA_EXPORT === "presets") {
    await $("#designMode").click();
    await $('[data-field="scene.duration"]').fill("1");
    await $('[data-field="scene.duration"]').press("Tab");
    for (const preset of ["full", "browser", "board"]) {
      if (preset !== "board") await $("#quality").selectOption(preset);
      const endpoint =
        preset === "full"
          ? "/api/export"
          : preset === "board"
            ? "/api/board"
            : "/api/browser-export/end";
      const req = page.waitForResponse((r) => r.url().endsWith(endpoint), {
        timeout: 35000,
      });
      await $(preset === "board" ? "#boardBtn" : "#exportBtn").click();
      const j = await (await req).json();
      assert.ok(j.id, JSON.stringify(j));
      const until = Date.now() + 50000;
      let result;
      do {
        await new Promise((r) => setTimeout(r, 450));
        result = await (await fetch(origin + "/api/job?id=" + j.id)).json();
      } while (
        ["running", "encoding"].includes(result.status) &&
        Date.now() < until
      );
      assert.equal(result.status, "complete", result.log);
      const f = path.join(tmp, result.url.slice("/render/".length));
      assert.ok(fs.existsSync(f));
      if (preset === "board") {
        const board = JSON.parse(
          fs.readFileSync(path.join(tmp, result.project, "board.json"), "utf8"),
        );
        assert.equal(board.motionCraft.version, 2);
        assert.equal(board.scenes[0].use[0].id, "studio-board-s1");
      } else {
        const track = JSON.parse(
          execFileSync("ffprobe", [
            "-v",
            "error",
            "-show_streams",
            "-of",
            "json",
            f,
          ]),
        ).streams[0];
        assert.equal(track.width, preset === "full" ? 1080 : 720);
        assert.equal(track.nb_frames, preset === "full" ? "30" : "24");
      }
      await $("#closeLog").click();
      console.log("PASS preset", preset);
    }
  }
  assert.deepEqual(errors, []);
  console.log("PASS three live previews");
} finally {
  await browser?.close();
  child.kill();
  if (child.exitCode === null) await once(child, "exit").catch(() => {});
  if (
    path.dirname(tmp) === os.tmpdir() &&
    path.basename(tmp).startsWith("motioncraft-check-")
  )
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
}
