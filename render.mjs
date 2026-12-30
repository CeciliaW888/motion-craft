import { spawn } from "node:child_process";
import { once } from "node:events";
import { rename, rm } from "node:fs/promises";
import path from "node:path";
import { launchMutedChrome } from "./upstream/skills/oil-video/kit/_internal/chrome-muted.mjs";
import { dimensions } from "./app/motion.mjs";

export async function renderMovie(p, url, out, preset, signal, progress) {
  const [w, h] = dimensions(p),
    factor = (preset === "hd" ? 720 : 1080) / Math.min(w, h);
  const width = Math.round(w * factor),
    height = Math.round(h * factor);
  const duration = p.scenes.reduce((n, s) => n + s.duration, 0),
    fps = preset === "hd" ? 24 : 30;
  const count = Math.ceil(duration * fps),
    tmp = out + ".partial.mp4",
    errors = [];
  const browser = await launchMutedChrome(errors);
  let encoder,
    completed = false;
  try {
    signal.throwIfAborted();
    await browser.call("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const loaded = new Promise((resolve) =>
      browser.on("Page.loadEventFired", resolve),
    );
    await browser.call("Page.navigate", { url });
    let timer;
    try {
      await Promise.race([
        loaded,
        new Promise(
          (_, reject) =>
            (timer = setTimeout(
              () => reject(Error("Preview timed out")),
              30000,
            )),
        ),
      ]);
    } finally {
      clearTimeout(timer);
    }
    await browser.evaluate(
      '(async()=>{if(!window.renderAt)throw Error("Preview unavailable. Check project revision");await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()))})()',
    );
    const audio = p.voice
      ? [
          "-i",
          path.resolve(path.dirname(out), "..", "voice.wav"),
          "-map",
          "0:v",
          "-map",
          "1:a",
          "-af",
          "apad",
          "-c:a",
          "aac",
          "-b:a",
          "192k",
        ]
      : ["-an"];
    encoder = spawn(
      "ffmpeg",
      [
        "-v",
        "error",
        "-f",
        "image2pipe",
        "-framerate",
        String(fps),
        "-vcodec",
        "png",
        "-i",
        "pipe:0",
        ...audio,
        "-t",
        String(duration),
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "17",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        tmp,
      ],
      { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] },
    );
    const done = new Promise((resolve) => {
      encoder.once("close", resolve);
      encoder.once("error", (e) => {
        errors.push(e.message);
        resolve(-1);
      });
    });
    encoder.stderr.on("data", (data) => errors.push(String(data)));
    encoder.stdin.on("error", (e) => errors.push(e.message));
    for (let n = 0; n < count; n++) {
      signal.throwIfAborted();
      if (errors.length) throw Error(errors.join("\n"));
      await browser.evaluate("window.renderAt(" + n / fps + ")");
      const { data } = await browser.call("Page.captureScreenshot", {
        format: "png",
        optimizeForSpeed: true,
        fromSurface: true,
      });
      if (!encoder.stdin.write(Buffer.from(data, "base64")))
        await once(encoder.stdin, "drain", { signal });
      progress(
        "Rendering · " +
          width +
          " × " +
          height +
          " · " +
          (n + 1) +
          " / " +
          count +
          " frames",
      );
    }
    encoder.stdin.end();
    const code = await done;
    signal.throwIfAborted();
    if (code !== 0 || errors.length)
      throw Error(errors.join("\n") || "FFmpeg stopped");
    await rename(tmp, out);
    completed = true;
  } finally {
    if (!completed && encoder) encoder.kill();
    await browser.close();
    if (!completed) await rm(tmp, { force: true }).catch(() => {});
  }
}
