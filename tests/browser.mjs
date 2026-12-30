import { projects } from "../projects-dir.mjs";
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
    path.join(projects, "ontology", f),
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
  let lastDialog = "";
  page.on("dialog", (d) => {
    lastDialog = d.message();
    return d.accept();
  });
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
            values: { color: "#cc4411", x: 1850 },
          },
        ],
      },
    }),
  );
  const sampleImage = await $("#designStage").screenshot();
  await $("#artOpen").click();
  await $("#look").selectOption("editorial");
  await $("#directionNote").fill("Protect the main headline");
  await $("#artFiles").setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: sampleImage,
  });
  await $("#artRefs img").waitFor();
  await $("#grabSequence").click();
  await $("#artFrames img").nth(2).waitFor({ timeout: 12000 });
  await shot("direction");
  await $("#artDone").click();
  await $("#request").fill("Rename this layer");
  const confirmed = page.waitForRequest((r) => r.url().endsWith("/api/agent"));
  const briefResponse = page.waitForResponse((r) =>
    r.url().endsWith("/api/agent/brief"),
  );
  await $("#briefBtn").click();
  const artBrief = await (await briefResponse).json();
  assert.ok(artBrief.brief, artBrief.error);
  assert.match(artBrief.brief, /Protect the main headline/);
  assert.match(artBrief.brief, /Editorial/);
  assert.doesNotMatch(artBrief.brief, /Oil Video|OilKit/);
  const links = [
    ...artBrief.brief.matchAll(/!\[Image \d+\]\((brief-[^)]+)\)/g),
  ];
  assert.equal(links.length, 4);
  for (const [, file] of links)
    assert.ok(fs.statSync(path.join(demo, file)).size > 1000);
  assert.doesNotMatch(
    await page.locator("body").innerText(),
    /Oil Video|OilKit|Oil storyboard|Codex/i,
  );
  console.log(
    "PASS direction, three captured frames and saved reference images",
  );
  assert.equal(await $("#agentBtn").innerText(), "Run AI agent");
  await $("#agentBtn").click();
  assert.match(lastDialog, /Run the AI agent/);
  assert.doesNotMatch(lastDialog, /Codex/i);
  assert.equal((await confirmed).postDataJSON().direction.images.length, 4);
  await $("#compare").click();
  await $("#downloadReview:enabled").waitFor();
  const flag = $("#reviewFlags button")
    .filter({ hasText: "Outside frame" })
    .first();
  await flag.click();
  assert.ok(+(await $("#compareTime").inputValue()) > 5);
  await $("#doneCompare").click();
  await $('[data-op="1"]').uncheck();
  await $("#compare").click();
  await page
    .frameLocator("iframe[title=After]")
    .locator("[data-object=dana]")
    .getByText("Aster")
    .waitFor({ state: "attached" });
  await $("#downloadReview:enabled").waitFor();
  await $("#reviewTools summary").click();
  await $("[data-score=intent]").selectOption({ label: "Works" });
  const download = page.waitForEvent("download");
  await $("#downloadReview").click();
  const file = await download;
  const report = JSON.parse(fs.readFileSync(await file.path(), "utf8"));
  assert.ok(report.result.frames >= 12);
  assert.equal(report.ratings.intent, "Works");
  assert.equal(report.changes.length, 1);
  assert.ok(!report.added.some((f) => f.reason === "Outside frame"));
  await shot("review");
  await $("#reviewNotes").fill("Retain the label and allow a longer hold");
  await $("#refineReview").click();
  await $("#artFrames img").waitFor();
  assert.match(await $("#passNote").innerText(), /intent: Works/);
  await shot("next-pass");
  await $("#artDone").click();
  const nextBrief = page.waitForResponse((r) =>
    r.url().endsWith("/api/agent/brief"),
  );
  await $("#briefBtn").click();
  const next = await (await nextBrief).json();
  assert.ok(next.brief, next.error);
  assert.match(next.brief, /allow a longer hold/);
  assert.match(next.brief, /proposed frame/);
  assert.match(next.brief, /replacement set/);
  assert.doesNotMatch(next.brief, /"x":1850/);
  assert.equal(JSON.parse(read("scene.json")).revision, rev + 2);
  console.log(
    "PASS selective revision, ratings, notes, draft capture and no changes before approval",
  );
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
  await $("#addPath").click();
  await $("#pathCanvas").waitFor();
  const box = await $("#pathCanvas").boundingBox();
  const place = (x, y) =>
    page.mouse.move(box.x + box.width * x, box.y + box.height * y, {
      steps: 4,
    });
  for (const [x, y] of [
    [0.15, 0.6],
    [0.4, 0.3],
    [0.7, 0.7],
    [0.85, 0.4],
  ]) {
    await place(x, y);
    await page.mouse.down();
    await place(x + 0.045, y + 0.04);
    await page.mouse.up();
  }
  assert.equal(await $("[data-anchor]").count(), 4);
  await $('[data-anchor="1"]').click();
  await $("#splitPoint").click();
  assert.equal(await $("[data-anchor]").count(), 5);
  await $("#pathUndo").click();
  assert.equal(await $("[data-anchor]").count(), 4);
  await $("#pathClosed").check();
  await $("#pathFilled").check();
  await shot("vector");
  await $("#pathApply").click();
  const pathEl = $("#designStage .obj.path");
  await pathEl.waitFor();
  const vectorId = await pathEl.getAttribute("data-object");
  assert.match(await pathEl.locator("path").getAttribute("d"), / C.* Z$/);
  await $("#editPath").click();
  await $("#pathClosed").uncheck();
  await $("#pathFilled").uncheck();
  await $("#pathApply").click();
  await $("#tracePath").click();
  await $('.keylist [data-jump="1.5"]').click();
  await $("#openCurve").click();
  await $("#curvePresets").getByText("Spring").click();
  const handle = await $('[data-control="1"]').boundingBox();
  await page.mouse.move(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(handle.x + 35, handle.y + 45, { steps: 3 });
  await page.mouse.up();
  assert.ok(+(await $("#cx1").inputValue()) > 0.25);
  await $("#curveChannel").selectOption("reveal");
  await $("#curvePresets").getByText("Accelerate").click();
  await shot("curve");
  await $("#curveApply").click();
  const diamond = $('[data-layer-id="' + vectorId + '"][data-point="1.5"]');
  await diamond.scrollIntoViewIfNeeded();
  const center = await diamond.boundingBox();
  await page.mouse.move(
    center.x + center.width / 2,
    center.y + center.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(center.x + 50, center.y + center.height / 2, {
    steps: 5,
  });
  await page.mouse.up();
  const end = Number(await $("[data-key-field=time]").inputValue());
  assert.ok(end > 1.5);
  await $("#saveBtn").click();
  await page.waitForFunction(() =>
    document.querySelector("#saveStatus").textContent.startsWith("Saved"),
  );
  const vectorProject = await $("#projects").inputValue();
  const saved = JSON.parse(
    fs.readFileSync(path.join(tmp, vectorProject, "scene.json")),
  );
  const vector = saved.scenes[0].objects.find((a) => a.id === vectorId);
  assert.ok(vector.keys[1].curve[0] > 0.25);
  assert.equal(vector.keys[1].curves.reveal.length, 4);
  await page.goto(origin + "/?project=" + vectorProject);
  await pathEl.waitFor();
  await $("#previewMode").click();
  const ink = page.frameLocator("#previewFrame").locator("[data-ink]");
  await ink.waitFor({ state: "attached" });
  await page.waitForFunction(
    () =>
      typeof document.querySelector("#previewFrame").contentWindow.renderAt ===
      "function",
  );
  const mid = await ink.evaluate((el, t) => {
    el.ownerDocument.defaultView.renderAt(t);
    return Number(el.style.strokeDashoffset);
  }, end / 2);
  assert.ok(Math.abs(mid - 0.875) < 0.002, "Bezier stroke midpoint " + mid);
  console.log(
    "PASS drawn path, handles, independent easing, key drag, save and preview",
  );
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
  for (const kind of process.env.QA_EXPORT === "vector"
    ? ["vector"]
    : ["type", "product", "data"]) {
    const last = await $("#projects").inputValue();
    await $("#examples").selectOption(kind);
    await page.waitForFunction(
      (last) => document.querySelector("#projects").value !== last,
      last,
    );
    const target = {
      type: "line2",
      product: "phone",
      data: "bar4",
      vector: "hiking-trail",
    }[kind];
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
    if (
      process.env.QA_EXPORT !== "full" &&
      kind !== "product" &&
      kind !== "vector"
    )
      continue;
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
      {
        product: "720x1280",
        type: "1280x720",
        data: "720x720",
        vector: "1280x720",
      }[kind],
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
    if (process.env.QA_EXPORT === "full" || kind === "vector") {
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
        const boardHTML = fs.readFileSync(f, "utf8");
        assert.ok(boardHTML.includes("MotionCraft"));
        assert.doesNotMatch(boardHTML, /alt="">Oil Video/);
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
  console.log("PASS live previews");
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
