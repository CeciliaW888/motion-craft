import { objectCSS, compile } from "./scene.mjs";
const XV = "http://www.w3.org/1999/xhtml",
  SV = "http://www.w3.org/2000/svg";
import { dimensions } from "./motion.mjs";
const FPS = 24;
const size = (p) =>
  dimensions(p).map((n) => Math.round((720 * n) / Math.min(...dimensions(p))));
let token;
export const setToken = (t) => (token = t);
const blobToData = (blob) =>
  new Promise((yes, no) => {
    const r = new FileReader();
    r.onload = () => yes(r.result);
    r.onerror = no;
    r.readAsDataURL(blob);
  });
const capture = async (doc, canvas, assetCache) => {
  const { width: W, height: H } = canvas;
  const world = [...doc.querySelectorAll(".world")].find(
    (e) => e.style.visibility === "visible",
  );
  if (!world) throw Error("No visible scene at frame");
  const copy = world.cloneNode(true);
  for (const img of copy.querySelectorAll("img")) {
    const src = new URL(img.getAttribute("src"), doc.baseURI).href;
    if (!assetCache.has(src))
      assetCache.set(src, await blobToData(await (await fetch(src)).blob()));
    img.src = assetCache.get(src);
  }
  const svg = document.createElementNS(SV, "svg");
  svg.setAttribute("width", W);
  svg.setAttribute("height", H);
  const fo = document.createElementNS(SV, "foreignObject");
  fo.setAttribute("width", "100%");
  fo.setAttribute("height", "100%");
  svg.append(fo);
  const div = document.createElementNS(XV, "div");
  div.style.cssText =
    "position:relative;overflow:hidden;width:" +
    W +
    "px;height:" +
    H +
    "px;background:#fbfaf7;";
  const st = document.createElementNS(XV, "style");
  st.textContent = "*{box-sizing:border-box}" + objectCSS;
  div.append(st, copy);
  fo.append(div);
  const xml = new XMLSerializer().serializeToString(svg);
  const uri = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
  const image = new Image();
  await new Promise((yes, no) => {
    image.onload = yes;
    image.onerror = () => no(Error("Browser could not capture SVG frame"));
    image.src = uri;
  });
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fbfaf7";
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(image, 0, 0, W, H);
  const blob = await new Promise((yes) =>
    canvas.toBlob(yes, "image/jpeg", 0.9),
  );
  if (!blob) throw Error("Canvas capture failed");
  return blob;
};
const post = async (url, body) => {
  const r = await fetch(url, {
    method: "POST",
    headers: { "X-Studio-Token": token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const b = await r.json();
  if (!r.ok) throw Error(b.error);
  return b;
};
export async function exportBrowser(project, onProgress, signal) {
  const [W, H] = size(project);
  const start = await post("/api/browser-export/start", {
    id: project.id,
    revision: project.revision,
  });
  const frame = document.createElement("iframe");
  frame.style.cssText =
    "position:fixed;left:-10000px;top:0;width:" +
    W +
    "px;height:" +
    H +
    "px;border:0;pointer-events:none";
  const onload = new Promise((yes, no) => {
    frame.onload = yes;
    frame.onerror = no;
  });
  frame.src =
    "/render/" +
    project.id +
    "/index.html?r=" +
    project.revision +
    "&export=" +
    Date.now();
  document.body.append(frame);
  try {
    await onload;
    const win = frame.contentWindow,
      doc = frame.contentDocument;
    if (typeof win.renderAt !== "function")
      throw Error("renderer not available in browser");
    await doc.fonts.ready;
    await Promise.all([...doc.images].map((img) => img.decode()));
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const assets = new Map();
    let batch = [];
    for (let n = 0; n < start.total; n++) {
      if (signal?.aborted) throw Error("Export cancelled");
      win.renderAt(n / FPS);
      batch.push(await capture(doc, c, assets));
      if (batch.length >= 24 || n === start.total - 1) {
        const r = await fetch("/api/browser-export/frames?id=" + start.id, {
          method: "POST",
          headers: {
            "X-Studio-Token": token,
            "Content-Type": "application/octet-stream",
            "X-Frames": String(batch.length),
          },
          body: new Blob(batch),
        });
        if (!r.ok) {
          let b = await r.json();
          throw Error(b.error || "Frame transfer failed");
        }
        batch = [];
        onProgress?.(n + 1, start.total);
        await new Promise(requestAnimationFrame);
      }
    }
    return await post("/api/browser-export/end", { id: start.id });
  } catch (e) {
    await post("/api/browser-export/cancel", { id: start.id }).catch(() => {});
    throw e;
  } finally {
    frame.remove();
  }
}
export async function boardStills(project) {
  const [W, H] = size(project);
  const frame = document.createElement("iframe");
  frame.style.cssText =
    "position:fixed;left:-10000px;top:0;width:" +
    W +
    "px;height:" +
    H +
    "px;border:0;pointer-events:none";
  const load = new Promise((yes, no) => {
    frame.onload = yes;
    frame.onerror = no;
  });
  frame.src =
    "/render/" +
    project.id +
    "/index.html?r=" +
    project.revision +
    "&board=" +
    Date.now();
  document.body.append(frame);
  try {
    await load;
    const win = frame.contentWindow,
      doc = frame.contentDocument;
    if (typeof win.renderAt !== "function") throw Error("preview unavailable");
    await doc.fonts.ready;
    await Promise.all([...doc.images].map((img) => img.decode()));
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const assets = new Map();
    let at = 0,
      stills = [];
    for (const s of project.scenes) {
      at += s.duration;
      win.renderAt(at - 0.05);
      const blob = await capture(doc, c, assets);
      stills.push({ id: s.id, data: (await blobToData(blob)).split(",")[1] });
    }
    return stills;
  } finally {
    frame.remove();
  }
}

export async function sampleFrames(project, times, kind) {
  const [width, height] = dimensions(project),
    factor = 960 / Math.max(width, height);
  const c = document.createElement("canvas"),
    cache = new Map(),
    frame = document.createElement("iframe");
  c.width = Math.round(width * factor);
  c.height = Math.round(height * factor);
  frame.style.cssText =
    "position:fixed;left:-10000px;top:0;pointer-events:none;border:0;width:" +
    c.width +
    "px;height:" +
    c.height +
    "px";
  const ready = new Promise((resolve) => (frame.onload = resolve));
  frame.srcdoc = compile(project, "/render/" + project.id + "/");
  document.body.append(frame);
  try {
    await ready;
    const doc = frame.contentDocument;
    await doc.fonts.ready;
    await Promise.all([...doc.images].map((img) => img.decode()));
    const items = [];
    for (const time of times) {
      frame.contentWindow.renderAt(time);
      const blob = await capture(doc, c, cache);
      items.push({ kind, time, data: (await blobToData(blob)).split(",")[1] });
    }
    return items;
  } finally {
    frame.remove();
  }
}
