import { answer } from "./answer.mjs";
import { openLibrary } from "./library.mjs";
import { timeline } from "./strip.mjs";
import { anchors, clipStart } from "./timing.mjs";
import { setupArt } from "./art.mjs";
import { openReview } from "./review.mjs";
import { openPath } from "./path-editor.mjs";
import { openCurve } from "./curve-editor.mjs";
import { setToken, exportBrowser, boardStills } from "./browser-export.mjs";
import {
  dimensions,
  pose,
  axes,
  easings,
  ancestorLocked,
  retime,
} from "./motion.mjs";
import { applyOperations, checkScope } from "./operations.mjs";
const session = await fetch("/api/session");
if (!session.ok) {
  document.body.innerHTML =
    '<p>MotionCraft has moved. <a href="http://127.0.0.1:17429/">Open the new editor</a> or run Start-MotionCraft.cmd.</p>';
  throw Error("Retired server");
}
const token = (await session.json()).token;
setToken(token);
let W = 1600,
  H = 900,
  previewDoc = "",
  exportControl = null;

import {
  tree,
  validate,
  compile,
  stable,
  objectCSS,
  markup,
  esc,
  makeObject,
  makeScene,
  motions,
} from "./scene.mjs";
const $ = (id) => document.getElementById(id),
  style = document.createElement("style");
style.textContent = objectCSS;
document.head.append(style);
let p,
  sceneId,
  objectId = null,
  mode = "design",
  t = 0,
  playing = false,
  muted = false,
  dirty = false,
  saving = false,
  saveTimer,
  frameReady = false,
  history = [],
  redo = [],
  drag = null,
  scale = 1,
  job = null,
  proposal = null;
const id = () => Math.random().toString(36).slice(2, 10);
const clone = (o) => structuredClone(o),
  scene = () => p.scenes.find((s) => s.id === sceneId) || p.scenes[0],
  obj = () => scene().objects.find((o) => o.id === objectId),
  total = () => p.scenes.reduce((n, s) => n + s.duration, 0),
  startOf = (s) =>
    p.scenes.slice(0, p.scenes.indexOf(s)).reduce((n, q) => n + q.duration, 0);
const status = (s) => {
  $("status").textContent = s;
};
async function api(url, method = "GET", data) {
  const r = await fetch(url, {
    method,
    headers: data
      ? { "X-Studio-Token": token, "Content-Type": "application/json" }
      : {},
    body: data ? JSON.stringify(data) : undefined,
  });
  const b = await r.json();
  if (!r.ok) throw Error(b.error || r.statusText);
  return b;
}
function dirtyUpdate() {
  dirty = true;
  $("saveStatus").textContent = "Unsaved";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => save().catch((e) => status(e.message)), 900);
}
function change(fn) {
  const old = clone(p);
  try {
    fn();
    validate(p);
    if (stable(old) === stable(p)) return;
    history.push(old);
    if (history.length > 80) history.shift();
    redo = [];
    dirtyUpdate();
  } catch (e) {
    p = old;
    status(e.message);
  }
  render();
}
function edit(values, kind = "edit", target = objectId) {
  change(() => {
    p = applyOperations(p, [{ kind, sceneId, objectId: target, values }]);
  });
}

function syncScope() {
  const target = obj(),
    box = $("scope");
  if (target) box.value = "object";
  else if (box.value !== "project") box.value = "scene";
  box.querySelector("[value=object]").disabled = !target;
  showScope();
}
function showScope() {
  const k = $("scope").value;
  $("scopeDisplay").textContent =
    k === "project"
      ? "All scenes and unlocked layers"
      : k === "scene"
        ? "Scene · " + scene().title
        : "Layer · " + (obj()?.text || obj()?.id);
}
$("scope").onchange = showScope;
function safeSelect() {
  if (!p.scenes.some((s) => s.id === sceneId)) sceneId = p.scenes[0].id;
  if (!scene().objects.some((o) => o.id === objectId)) objectId = null;
}
async function save(force = false) {
  if (drag) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => save().catch((e) => status(e.message)), 300);
    return p;
  }
  if (!dirty) return p;
  if (saving) {
    await new Promise((r) => setTimeout(r, 150));
    return save(force);
  }
  saving = true;
  const sent = clone(p);
  try {
    const q = await api("/api/project", "POST", sent);
    if (p.id !== sent.id) throw Error("Project changed during save");
    p.revision = q.revision;
    dirty =
      JSON.stringify({ ...p, revision: sent.revision }) !==
      JSON.stringify(sent);
    $("saveStatus").textContent = dirty ? "Unsaved" : "Saved · r" + p.revision;
    status("Project saved");
    if (dirty) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => save().catch((e) => status(e.message)), 500);
    }
    return p;
  } catch (e) {
    $("saveStatus").textContent = "Save failed";
    status(e.message);
    throw e;
  } finally {
    saving = false;
  }
}
async function loadProject(id) {
  pause();
  if (p && dirty) await save();
  p = await api("/api/project?id=" + encodeURIComponent(id));
  art.reset();
  $("agentAnswer").hidden = true;
  multi = [];
  strip.loadWave(p);
  $("request").value = "";
  history = [];
  redo = [];
  sceneId = p.scenes[0].id;
  objectId = null;
  t = 0;
  dirty = false;
  mode = "design";
  document.querySelector(".right").scrollTop = 0;
  $("scope").value = "scene";
  proposal = null;
  $("proposal").hidden = true;
  $("saveStatus").textContent = "Saved · r" + p.revision;
  $("voice").src = p.voice ? "/render/" + p.id + "/" + p.voice : "";
  $("voice").muted = muted;
  render();
  refreshProjects();
}
async function refreshProjects() {
  const list = await api("/api/projects");
  $("projects").innerHTML = list
    .map(
      (x) => '<option value="' + esc(x.id) + '">' + esc(x.title) + "</option>",
    )
    .join("");
  if (p) $("projects").value = p.id;
}
function selectScene(s) {
  pause();
  $("scope").value = "scene";
  sceneId = s.id;
  objectId = null;
  t = startOf(s);
  render();
  if (mode === "preview") seek(t);
}
function selectObject(id, add = false) {
  if (!add) multi = [];
  objectId = id;
  renderInspector();
  renderStage();
  renderTracks();
  renderLayers();
  syncScope();
}
function render() {
  safeSelect();
  [W, H] = dimensions(p);
  $("removeScene").disabled = p.scenes.length === 1;
  $("removeScene").title = "Delete “" + scene().title + "” after confirmation";
  $("ratio").value = p.ratio;
  $("canvasSize").textContent = W + " × " + H;
  t = clamp(t, 0, total() - 0.001);
  renderSceneList();
  renderStage();
  renderInspector();
  renderLayers();
  renderTracks();
  $("sceneCaption").textContent = scene().title;
  $("stageLabel").textContent =
    "SCENE " + String(p.scenes.indexOf(scene()) + 1).padStart(2, "0");
  syncScope();
  $("seek").max = total();
  $("seek").value = t;
  timeLabel();
  $("undo").disabled = !history.length;
  $("redo").disabled = !redo.length;
  $("designMode").classList.toggle("active", mode === "design");
  $("previewMode").classList.toggle("active", mode === "preview");
}
function timeLabel() {
  strip.updateClock(t - startOf(scene()), playing);
  $("tracks").style.setProperty(
    "--time",
    clamp(((t - startOf(scene())) / scene().duration) * 100, 0, 100) + "%",
  );
  $("timeLabel").textContent = t.toFixed(2) + " / " + total().toFixed(2) + " s";
  $("seek").value = t;
}
function renderSceneList() {
  $("scenes").innerHTML = p.scenes
    .map(
      (s, i) =>
        '<div class="scene-entry ' +
        (s.id === sceneId ? "active" : "") +
        '" data-scene="' +
        s.id +
        '"><div class="scene-preview" style="background:' +
        (s.background || "#fbfaf7") +
        '"><div class="world mini-world" style="width:' +
        W +
        "px;height:" +
        H +
        "px;background:" +
        (s.background || "#fbfaf7") +
        ";left:" +
        (82 - W * Math.min(82 / W, 47 / H)) / 2 +
        "px;transform:scale(" +
        Math.min(82 / W, 47 / H) +
        ')">' +
        tree(s, "/render/" + p.id + "/", "", true) +
        '</div></div><div class="scene-info"><b>' +
        esc(s.title) +
        "</b><small>" +
        String(i + 1).padStart(2, "0") +
        " · " +
        s.duration.toFixed(1) +
        's</small></div><div class="scene-ops"><button data-scene-up="' +
        s.id +
        '" title="Move earlier">↑</button><button data-scene-down="' +
        s.id +
        '" title="Move later">↓</button></div></div>',
    )
    .join("");
}
function fit() {
  let el = $("stageWrap");
  let w = Math.min(el.clientWidth, (el.clientHeight * W) / H);
  if (w < 30) return;
  let h = (w * H) / W;
  $("stageFrame").style.width = w + "px";
  $("stageFrame").style.height = h + "px";
  scale = w / W;
  $("designStage").style.transform = "scale(" + scale + ")";
  $("zoomLabel").textContent = Math.round(scale * 100) + "% · Fit";
}
new ResizeObserver(fit).observe($("stageWrap"));
function renderStage() {
  const stage = $("designStage");
  stage.hidden = mode === "preview";
  $("previewFrame").hidden = mode !== "preview";
  if (mode === "design") {
    stage.style.cssText =
      "width:" +
      W +
      "px;height:" +
      H +
      "px;background:" +
      (scene().background || "#fbfaf7");
    stage.innerHTML = tree(scene(), "/render/" + p.id + "/", "", true);
    let e = stage.querySelector('[data-object="' + objectId + '"]');
    if (e) {
      e.classList.add("selected");
      if (!ancestorLocked(scene(), obj()))
        e.insertAdjacentHTML(
          "beforeend",
          '<div class="resize-handle" data-resize="1"></div>',
        );
    }
    for (const a of scene().objects)
      if (ancestorLocked(scene(), a))
        stage
          .querySelector('[data-object="' + a.id + '"]')
          ?.classList.add("locked");
  }
  fit();
  if (mode === "preview") refreshFrame();
}
function field(label, name, value, kind = "text", wide = false, options = []) {
  let content = "";
  if (kind === "textarea")
    content =
      '<textarea aria-label="' +
      esc(label) +
      '" data-field="' +
      name +
      '">' +
      esc(value ?? "") +
      "</textarea>";
  else if (kind === "select")
    content =
      '<select aria-label="' +
      esc(label) +
      '" data-field="' +
      name +
      '">' +
      options
        .map((o) => {
          let v = Array.isArray(o) ? o[0] : o,
            l = Array.isArray(o) ? o[1] : o;
          return (
            '<option value="' +
            esc(v) +
            '" ' +
            (v === value ? "selected" : "") +
            ">" +
            esc(l) +
            "</option>"
          );
        })
        .join("") +
      "</select>";
  else
    content =
      '<input aria-label="' +
      esc(label) +
      '" data-field="' +
      name +
      '" type="' +
      kind +
      '" value="' +
      esc(value ?? "") +
      '" ' +
      (kind === "number" ? 'step=".1"' : "") +
      ">";
  return (
    '<div class="field ' +
    (wide ? "wide" : "") +
    '"><label>' +
    esc(label) +
    "</label>" +
    content +
    "</div>"
  );
}
function renderInspector() {
  let a = obj(),
    s = scene();
  if (a) {
    $("inspector").innerHTML =
      '<div class="form-section"><h3>' +
      esc(a.type.toUpperCase()) +
      ' <span class="quiet">' +
      esc(a.id) +
      '</span></h3><div class="form-grid">' +
      field("Text", "text", a.text, "textarea", true) +
      field("Subtitle", "sub", a.sub, "textarea", true) +
      field("X", "x", a.x, "number") +
      field("Y", "y", a.y, "number") +
      field("Width", "w", a.w, "number") +
      field("Height", "h", a.h, "number") +
      field("Font size", "fontSize", a.fontSize, "number") +
      field("Radius", "radius", a.radius ?? 24, "number") +
      field("Fill", "fill", a.fill, "color") +
      field("Ink", "color", a.color, "color") +
      field("Animation", "motion", a.motion, "select", true, motions) +
      field("Land at (sec)", "at", a.at, "number", true) +
      field("Visible from", "in", a.in ?? 0, "number") +
      field("Visible until", "out", a.out ?? s.duration, "number") +
      field("Parent group", "parent", a.parent || "", "select", true, [
        ["", "Canvas"],
        ...s.objects
          .filter((o) => o.type === "group" && o !== a)
          .map((o) => [o.id, o.text || o.id]),
      ]) +
      (a.type === "group"
        ? field(
            "Clip children",
            "clip",
            a.clip ? "Yes" : "No",
            "select",
            true,
            ["No", "Yes"],
          )
        : "") +
      field("Alignment", "align", a.align || "left", "select", false, [
        "left",
        "center",
        "right",
      ]) +
      field("Weight", "weight", String(a.weight || 700), "select", false, [
        "400",
        "500",
        "600",
        "700",
        "800",
        "900",
      ]) +
      '</div><div class="row"><button id="lockObj">' +
      (a.locked ? "🔒 Unlock" : "🔓 Lock") +
      '</button><button id="duplicateObj">Duplicate</button><button id="removeObj">Delete</button></div><div class="row"><button id="focusObj">＋ Camera close-up</button></div><div class="row"><button id="lower">Lower</button><button id="raise">Raise</button></div><div class="row"><button id="linkCopy">Linked copy</button>' +
      (a.component ? '<button id="publish">Sync style & text</button>' : "") +
      '</div><div class="row"><button id="carry">Copy to next scene</button></div></div>';
    $("inspector")
      .querySelector(".form-section h3")
      .insertAdjacentHTML(
        "afterend",
        (a.type === "path"
          ? '<div class="row"><button id="editPath">Edit path</button><button id="tracePath">Trace stroke</button></div>'
          : "") + keyEditor(a),
      );
    if (a.type === "path") {
      for (const name of ["sub", "radius", "fontSize", "align", "weight"])
        $("inspector")
          .querySelector('[data-field="' + name + '"]')
          .closest(".field")
          .remove();
      $("inspector")
        .querySelector('[data-field="text"]')
        .closest(".field")
        .querySelector("label").textContent = "Layer name";
    }
    return;
  }
  $("inspector").innerHTML =
    '<div class="form-section"><h3>Scene settings</h3><div class="form-grid">' +
    field(
      "Background",
      "scene.background",
      s.background || "#fbfaf7",
      "color",
      true,
    ) +
    field("Scene title", "scene.title", s.title, "text", true) +
    field("Duration (seconds)", "scene.duration", s.duration, "number", true) +
    field("Narration", "scene.say", s.say, "textarea", true) +
    field("Visual intent", "scene.see", s.see, "textarea", true) +
    field("Motion direction", "scene.move", s.move, "textarea", true) +
    field("Carry forward", "scene.keep", s.keep, "text", true) +
    '</div><div class="row"><button id="duplicateScene">Duplicate</button><button id="deleteScene" ' +
    (p.scenes.length === 1 ? "disabled" : "") +
    '>Delete scene</button></div><h3>Camera cues</h3><div id="cameraList">' +
    (s.camera || [])
      .map(
        (c) =>
          '<div class="field"><label>' +
          esc(c.type) +
          " · " +
          c.at.toFixed(1) +
          ' s</label><div class="row"><input type="number" step=".1" data-camera="' +
          c.id +
          '" value="' +
          c.at +
          '"><button data-delete-camera="' +
          c.id +
          '">×</button></div></div>',
      )
      .join("") +
    '</div><button id="wideCamera">＋ Wide shot</button><h3>Creative direction</h3>' +
    field(
      "Director’s brief",
      "project.director",
      p.director,
      "textarea",
      true,
    ) +
    "</div>";
}
function renderLayers() {
  let s = scene();
  $("layerCount").textContent = s.objects.length + " objects";
  $("layers").innerHTML = s.objects
    .slice()
    .reverse()
    .map(
      (a) =>
        '<div class="layer ' +
        (picks().includes(a.id) ? "active" : "") +
        '" data-layer="' +
        a.id +
        '"><span>' +
        {
          text: "T",
          card: "▢",
          note: "▤",
          arrow: "↗",
          image: "▧",
          circle: "○",
          group: "▣",
          shape: "◆",
          path: "✎",
        }[a.type] +
        "</span><b>" +
        (a.parent ? "↳ " : "") +
        esc(a.text || a.type) +
        '</b><button data-lock="' +
        a.id +
        '" title="Toggle lock">' +
        (a.locked ? "🔒" : "🔓") +
        "</button></div>",
    )
    .join("");
}
let multi = [],
  multiScene = null;
function picks() {
  if (multiScene !== sceneId || !objectId || !multi.includes(objectId))
    multi = [];
  multi = multi.filter((id) => scene().objects.some((a) => a.id === id));
  return multi.length ? [...multi] : objectId ? [objectId] : [];
}
function selectTrack(id, event) {
  if (event.ctrlKey || event.metaKey || event.shiftKey) {
    const old = picks();
    multiScene = sceneId;
    multi = old.includes(id) ? old.filter((x) => x !== id) : [...old, id];
    selectObject(multi.at(-1) || null, true);
    status(
      multi.length +
        " selected for timing · Inspector and AI use the active layer",
    );
  } else selectObject(id);
}
function removeScene() {
  const s = scene();
  if (p.scenes.length <= 1) return;
  if (!confirm("Delete scene “" + s.title + "”? You can undo this edit."))
    return;
  pause();
  change(() => {
    const index = p.scenes.indexOf(s);
    p.scenes.splice(index, 1);
    const next = p.scenes[Math.min(index, p.scenes.length - 1)];
    sceneId = next.id;
    t = startOf(next);
    objectId = null;
    multi = [];
  });
}
$("removeScene").onclick = removeScene;
const strip = timeline({
  current: () => ({
    scene: scene(),
    local: t - startOf(scene()),
    start: startOf(scene()),
    ids: picks(),
  }),
  seekLocal(local) {
    pause();
    if (mode !== "preview") {
      mode = "preview";
      render();
    }
    seek(startOf(scene()) + clamp(local, 0, scene().duration - 0.001));
    if (obj()) renderInspector();
  },
  select: selectTrack,
  move(layers) {
    pause();
    change(() => {
      for (const layer of layers)
        Object.assign(
          scene().objects.find((a) => a.id === layer.id),
          layer,
        );
    });
  },
  pause,
  notify: status,
});
$("quality").addEventListener("change", renderTracks);
$("presets").onclick = () => {
  pause();
  openLibrary(
    p,
    scene(),
    picks(),
    objectId,
    t - startOf(scene()),
    (s, ids, at) => {
      change(() => {
        p.scenes[p.scenes.indexOf(scene())] = s;
        multi = [...ids];
        multiScene = sceneId;
        objectId = ids.at(-1);
        t = startOf(s) + at;
        mode = "preview";
      });
      seek(t);
      status("Motion applied · edit its keys or undo");
    },
  );
};
function renderTracks() {
  let s = scene();
  $("timelineSummary").textContent =
    total().toFixed(2) + "s · " + p.scenes.length + " scenes";
  $("sceneTrack").innerHTML = p.scenes
    .map(
      (q) =>
        '<div class="scene-block ' +
        (q.id === s.id ? "active" : "") +
        '" data-track-scene="' +
        q.id +
        '" style="flex:' +
        q.duration +
        '">' +
        esc(q.title) +
        " · " +
        q.duration.toFixed(1) +
        "s</div>",
    )
    .join("");
  let rows = s.objects
    .map(
      (a) =>
        '<div class="track"><div class="track-name">' +
        esc(a.text || a.type) +
        '</div><div class="track-lane" data-lane="' +
        a.id +
        '"><div class="clip ' +
        (a.id === objectId ? "active" : "") +
        '" data-clip="' +
        a.id +
        '" style="left:' +
        Math.min(98, (100 * a.at) / s.duration) +
        "%;width:" +
        Math.max(1, (100 * ((a.out ?? s.duration) - a.at)) / s.duration) +
        '%"></div>' +
        markers(a, s) +
        "</div></div>",
    )
    .join("");
  let cams = (s.camera || [])
    .map(
      (c) =>
        '<div class="clip camera" data-cam="' +
        c.id +
        '" style="left:' +
        (100 * c.at) / s.duration +
        '%;width:3%"></div>',
    )
    .join("");
  $("tracks").innerHTML =
    '<div class="track"><div class="track-name">◉ Camera</div><div class="track-lane">' +
    cams +
    "</div></div>" +
    (p.voice
      ? '<div class="track"><div class="track-name">♪ Narration</div><div class="track-lane"><div class="clip audio" style="left:0;width:100%"></div></div></div>'
      : "") +
    rows;
  strip.decorate();
  $("nudgeBack").disabled = $("nudgeForward").disabled = !picks().length;
}
let playbackId = 0;
function playState(label) {
  const btn = $("play");
  btn.classList.toggle("playing", playing);
  btn.title = label + " (Space)";
  btn.setAttribute("aria-label", label);
}
$("stop").onclick = () => {
  pause();
  mode = "preview";
  seek(0);
  render();
  seek(0);
};
function pause() {
  playbackId++;
  playing = false;
  playState("Play");
  $("voice").pause();
}
function refreshFrame() {
  const html = compile(p, "/render/" + p.id + "/");
  if (previewDoc === html) return;
  previewDoc = html;
  frameReady = false;
  $("previewFrame").srcdoc = html;
}
async function preview() {
  pause();
  mode = "preview";
  render();
}
function seek(q) {
  t = Math.max(0, Math.min(total() - 0.001, q));
  timeLabel();
  let at = 0;
  const s =
    p.scenes.find((s) => {
      let hit = t >= at && t < at + s.duration;
      at += s.duration;
      return hit;
    }) || p.scenes.at(-1);
  if (s.id !== sceneId) {
    $("scope").value = "scene";
    sceneId = s.id;
    objectId = null;
    syncScope();
    renderSceneList();
    renderTracks();
    timeLabel();
    renderInspector();
    renderLayers();
    $("sceneCaption").textContent = s.title;
    $("stageLabel").textContent =
      "SCENE " + String(p.scenes.indexOf(s) + 1).padStart(2, "0");
  }
  if (frameReady && mode === "preview") {
    const win = $("previewFrame").contentWindow;
    win.__studioTime = t;
    win.renderAt?.(t);
  }
  if (p.voice && !playing && Math.abs($("voice").currentTime - t) > 0.2)
    $("voice").currentTime = t;
}
$("previewFrame").addEventListener("load", () => {
  frameReady = typeof $("previewFrame").contentWindow.renderAt === "function";
  if (mode !== "preview") return;
  if (!frameReady) {
    status("Preview failed");
    return;
  }
  seek(t);
  status("Preview ready");
});
async function play() {
  if (playing) {
    pause();
    return;
  }
  if (mode !== "preview" || dirty) await preview();
  if (t >= total() - 0.1) t = 0;
  playing = true;
  const run = ++playbackId;
  playState("Pause");
  const start = performance.now(),
    from = t;
  if (p.voice) {
    $("voice").currentTime = t;
    $("voice")
      .play()
      .catch(() => {});
  }
  function tick(now) {
    if (!playing || run !== playbackId) return;
    let q = from + (now - start) / 1000;
    if (q >= total()) {
      seek(total() - 0.001);
      pause();
      return;
    }
    seek(q);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
$("play").onclick = () => play().catch((e) => status(e.message));
$("previewMode").onclick = () => preview().catch((e) => status(e.message));
$("designMode").onclick = () => {
  pause();
  mode = "design";
  render();
};
$("seek").oninput = async (e) => {
  const q = Number(e.target.value);
  pause();
  if (mode !== "preview") await preview();
  seek(q);
  if (obj()) renderInspector();
};
$("mute").onclick = () => {
  muted = !muted;
  $("voice").muted = muted;
  $("mute").textContent = muted ? "♪ Muted" : "♪ Voice";
};
$("scenes").onclick = (e) => {
  const up = e.target.closest("[data-scene-up]"),
    down = e.target.closest("[data-scene-down]");
  if (up || down) {
    const idx = p.scenes.findIndex(
      (s) => s.id === (up?.dataset.sceneUp || down?.dataset.sceneDown),
    );
    const to = idx + (up ? -1 : 1);
    if (to >= 0 && to < p.scenes.length)
      change(() => {
        const [s] = p.scenes.splice(idx, 1);
        p.scenes.splice(to, 0, s);
      });
    return;
  }
  const el = e.target.closest("[data-scene]");
  if (el) selectScene(p.scenes.find((s) => s.id === el.dataset.scene));
};
$("sceneTrack").onclick = (e) => {
  const el = e.target.closest("[data-track-scene]");
  if (el) selectScene(p.scenes.find((s) => s.id === el.dataset.trackScene));
};
$("layers").onclick = (e) => {
  const l = e.target.closest("[data-lock]");
  if (l) {
    const a = scene().objects.find((o) => o.id === l.dataset.lock);
    change(() => (a.locked = !a.locked));
    return;
  }
  const el = e.target.closest("[data-layer]");
  if (el) selectTrack(el.dataset.layer, e);
};
$("clearSelection").onclick = () => selectObject(null);
function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}
$("inspector").onchange = (e) => {
  const el = e.target,
    k = el.dataset.field;
  if (el.dataset.camera) {
    const camera = clone(scene().camera);
    camera.find((c) => c.id === el.dataset.camera).at = clamp(
      +el.value,
      0,
      scene().duration,
    );
    edit({ camera }, "scene");
    return;
  }
  if (!k) return;
  let val = el.type === "number" ? Number(el.value) : el.value;
  if (k.startsWith("scene.")) return edit({ [k.slice(6)]: val }, "scene");
  if (k === "project.director") return change(() => (p.director = val));
  if (!obj()) return;
  if (k === "clip") val = val === "Yes";
  if (k === "weight") val = Number(val);
  if (k === "parent") {
    const origin = (group) => {
      let x = 0,
        y = 0;
      while (group) {
        const o = scene().objects.find((o) => o.id === group);
        x += o.x;
        y += o.y;
        group = o.parent;
      }
      return { x, y };
    };
    const from = origin(obj().parent),
      to = origin(val);
    return edit({
      parent: val || null,
      x: obj().x + from.x - to.x,
      y: obj().y + from.y - to.y,
    });
  }
  edit({ [k]: val });
};
$("inspector").onclick = (e) => {
  let a = obj(),
    s = scene(),
    k = e.target.id;
  if (k === "lockObj" && a) change(() => (a.locked = !a.locked));
  if (k === "removeObj" && a && !ancestorLocked(s, a))
    change(() => {
      if (s.objects.some((o) => o.parent === a.id))
        throw Error("Move children to Canvas before deleting a group");
      s.objects = s.objects.filter((x) => x.id !== a.id);
      s.camera = (s.camera || []).filter((c) => c.target !== a.id);
      objectId = null;
    });
  if (k === "duplicateObj" && a)
    change(() => {
      const duplicate = (source, parent, offset) => {
        const n = {
          ...clone(source),
          id: "obj-" + id(),
          x: source.x + offset,
          y: source.y + offset,
          locked: false,
        };
        if (parent) n.parent = parent;
        delete n.component;
        const children = s.objects.filter((o) => o.parent === source.id);
        s.objects.push(n);
        for (const child of children) duplicate(child, n.id, 0);
        return n;
      };
      objectId = duplicate(a, a.parent, 30).id;
    });
  if (k === "duplicateScene")
    change(() => {
      let q = clone(s);
      q.id = "scene-" + id();
      q.title += " copy";
      p.scenes.splice(p.scenes.indexOf(s) + 1, 0, q);
      sceneId = q.id;
      t = startOf(q);
      objectId = null;
    });
  if (k === "deleteScene") removeScene();
  if (k === "focusObj" && a)
    change(() => {
      (s.camera ??= []).push({
        id: "cam-" + id(),
        type: "close",
        target: a.id,
        at: Math.min(s.duration, Math.max(1, t - startOf(s))),
        fill: 0.67,
      });
      status("Camera cue added at playhead");
    });
  if (k === "wideCamera")
    change(() => {
      (s.camera ??= []).push({
        id: "cam-" + id(),
        type: "wide",
        at: Math.min(s.duration, Math.max(0, t - startOf(s))),
        fill: 1,
      });
    });
  if (e.target.dataset.deleteCamera)
    change(
      () =>
        (s.camera = s.camera.filter(
          (c) => c.id !== e.target.dataset.deleteCamera,
        )),
    );
};
$("addScene").onclick = () =>
  change(() => {
    let s = makeScene("scene-" + id(), "New scene");
    p.scenes.push(s);
    sceneId = s.id;
    t = startOf(s);
    objectId = null;
    mode = "design";
  });
function add(type, opts = {}) {
  if (mode === "preview") {
    pause();
    mode = "design";
  }
  change(() => {
    let a = makeObject("obj-" + id(), type, {
      x: Math.min(200, W / 6),
      y: 300,
      at: Math.min(1, scene().duration),
      ...opts,
    });
    scene().objects.push(a);
    objectId = a.id;
  });
}
$("addPath").onclick = () => {
  pause();
  const w = Math.min(W * 0.72, 920),
    h = Math.min(H * 0.63, w * 0.68);
  const a = makeObject("draft", "path", {
    text: "Vector path",
    w,
    h,
    x: (W - w) / 2,
    y: (H - h) / 2,
    radius: 0,
    motion: "none",
    at: 0,
    filled: false,
    strokeWidth: 12,
    fill: "#a4ebcd",
    color: "#267d69",
    contours: [{ closed: false, points: [] }],
  });
  openPath(a, (values) => {
    const { id, type, ...rest } = a;
    add(type, { ...rest, ...values });
  });
};
$("addShape").onclick = () => add("shape", { text: "", motion: "none", at: 0 });
$("addCircle").onclick = () =>
  add("circle", { text: "", w: 240, h: 240, motion: "grow" });
$("addGroup").onclick = () =>
  add("group", {
    text:
      "Group " + (scene().objects.filter((a) => a.type === "group").length + 1),
    x: 0,
    y: 0,
    w: W,
    h: H,
    motion: "none",
    at: 0,
    radius: 0,
  });
$("addText").onclick = () =>
  add("text", { w: 660, h: 85, motion: "none", at: 0 });
$("addCard").onclick = () => add("card");
$("addNote").onclick = () => add("note", { fill: "#f3ede0" });
$("addArrow").onclick = () => add("arrow", { w: 250, h: 65, motion: "draw" });
$("addImage").onclick = () => $("imageFile").click();
$("imageFile").onchange = async (e) => {
  try {
    const f = e.target.files[0];
    if (!f) return;
    const raw = await new Promise((ok, no) => {
      let r = new FileReader();
      r.onload = () => ok(r.result.split(",")[1]);
      r.onerror = no;
      r.readAsDataURL(f);
    });
    const asset = await api("/api/asset", "POST", {
      id: p.id,
      name: f.name,
      data: raw,
    });
    add("image", {
      src: asset.src,
      text: f.name,
      fill: "#ffffff",
      w: 480,
      h: 300,
    });
  } catch (e) {
    status(e.message);
  } finally {
    e.target.value = "";
  }
};
$("designStage").addEventListener("pointerdown", (e) => {
  let el = e.target.closest("[data-object]");
  if (!el) {
    selectObject(null);
    return;
  }
  let a = scene().objects.find((x) => x.id === el.dataset.object);
  if (!a) return;
  let resize = !!e.target.closest("[data-resize]");
  multi = [];
  objectId = a.id;
  renderInspector();
  renderLayers();
  renderTracks();
  syncScope();
  if (ancestorLocked(scene(), a)) {
    renderStage();
    return;
  }
  drag = {
    before: clone(p),
    a,
    startX: e.clientX,
    startY: e.clientY,
    x: a.x,
    y: a.y,
    w: a.w,
    h: a.h,
    resize,
    kind: "canvas",
  };
  e.preventDefault();
});
window.addEventListener("pointermove", (e) => {
  if (!drag) return;
  if (drag.kind === "key") {
    if (Math.abs(e.clientX - drag.startX) < 2 && !drag.moved) return;
    drag.moved = true;
    const n =
      drag.at + ((e.clientX - drag.startX) * scene().duration) / drag.width;
    const dest = clamp(
      strip.snap(n, drag.targets, drag.width, e.altKey),
      drag.min,
      drag.max,
    );
    drag.key.time = dest;
    drag.el.style.left = (100 * dest) / scene().duration + "%";
    drag.el.title = dest.toFixed(3) + "s";
    t = startOf(scene()) + Math.min(scene().duration - 0.001, dest);
    timeLabel();
    return;
  }
  if (drag.kind === "clip") {
    if (Math.abs(e.clientX - drag.startX) < 2 && !drag.moved) return;
    drag.moved = true;
    strip.dragClip(drag, e);
    return;
  }
  let a = drag.a,
    dx = (e.clientX - drag.startX) / scale,
    dy = (e.clientY - drag.startY) / scale;
  if (drag.resize) {
    a.w = Math.round(clamp(drag.w + dx, 10, 3200));
    a.h = Math.round(clamp(drag.h + dy, 10, 1800));
  } else {
    a.x = Math.round(clamp(drag.x + dx, -1600, 3200));
    a.y = Math.round(clamp(drag.y + dy, -900, 1800));
  }
  renderStage();
});
function finishDrag(e) {
  if (!drag) return;
  const { before, kind, at, key } = drag;
  drag = null;
  if (kind === "key" && e.type !== "pointercancel")
    t = startOf(scene()) + Math.min(scene().duration - 0.001, key.time);
  if (e.type === "pointercancel") p = before;
  try {
    validate(p);
    if (stable(p) !== stable(before)) {
      history.push(before);
      if (history.length > 80) history.shift();
      redo = [];
      dirtyUpdate();
    }
  } catch (err) {
    p = before;
    status(err.message);
  }
  render();
  if (kind === "key") seek(t);
}
window.addEventListener("pointerup", finishDrag);
window.addEventListener("pointercancel", finishDrag);
$("tracks").addEventListener("pointerdown", (e) => {
  const mark = e.target.closest("[data-point]");
  if (mark) {
    pause();
    const a = scene().objects.find((o) => o.id === mark.dataset.layerId);
    if (!a || ancestorLocked(scene(), a)) return;
    const i = a.keys.findIndex((k) => k.time === +mark.dataset.point);
    if (i < 0) return;
    const key = a.keys[i];
    multi = [];
    objectId = a.id;
    syncScope();
    const min = i ? a.keys[i - 1].time + 0.0001 : 0,
      max = a.keys[i + 1] ? a.keys[i + 1].time - 0.0001 : scene().duration;
    if (min > max) return;
    drag = {
      kind: "key",
      targets: anchors(scene(), [a.id], t - startOf(scene())),
      before: clone(p),
      key,
      at: key.time,
      min,
      max,
      el: mark,
      width: mark.parentElement.clientWidth,
      startX: e.clientX,
    };
    e.preventDefault();
    return;
  }
  const el = e.target.closest("[data-clip]");
  if (!el) return;
  const a = scene().objects.find((x) => x.id === el.dataset.clip);
  if (!a) return;
  pause();
  if (e.ctrlKey || e.shiftKey || e.metaKey) {
    selectTrack(a.id, e);
    e.preventDefault();
    return;
  }
  if (!picks().includes(a.id)) multi = [];
  objectId = a.id;
  syncScope();
  const ids = picks();
  if (
    scene().objects.some(
      (o) => ids.includes(o.id) && ancestorLocked(scene(), o),
    )
  ) {
    selectObject(a.id);
    status("Deselect locked layers before moving.");
    return;
  }
  drag = {
    before: clone(p),
    ids,
    startX: e.clientX,
    width: el.parentElement.clientWidth,
    at: clipStart(a),
    targets: anchors(scene(), ids, t - startOf(scene())),
    kind: "clip",
  };
  renderInspector();
  renderLayers();
  e.preventDefault();
});
$("tracks").onclick = (e) => {
  const mark = e.target.closest("[data-point]");
  if (mark) {
    pause();
    seek(
      startOf(scene()) +
        Math.min(scene().duration - 0.001, Number(mark.dataset.point)),
    );
    selectObject(mark.dataset.layerId);
    return;
  }
  let el = e.target.closest("[data-cam]");
  if (el) {
    let c = scene().camera.find((c) => c.id === el.dataset.cam);
    seek(startOf(scene()) + c.at);
  }
};
function undo() {
  if (!history.length) return;
  redo.push(clone(p));
  let old = history.pop();
  old.revision = p.revision;
  p = old;
  safeSelect();
  dirtyUpdate();
  render();
}
function redoFn() {
  if (!redo.length) return;
  history.push(clone(p));
  let old = redo.pop();
  old.revision = p.revision;
  p = old;
  dirtyUpdate();
  render();
}
$("undo").onclick = undo;
$("redo").onclick = redoFn;
window.addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]")) return;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName))
    return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    save().catch(() => {});
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    undo();
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
    e.preventDefault();
    redoFn();
  }
  if (e.key === "," || e.key === ".") {
    e.preventDefault();
    strip.step(e.key === "," ? -1 : 1);
    return;
  }
  if (e.code === "Space") {
    e.preventDefault();
    play().catch((e) => status(e.message));
  }
  const a = obj();
  if (a && !ancestorLocked(scene(), a) && mode === "design") {
    if (e.key === "Delete") {
      e.preventDefault();
      change(() => {
        scene().objects = scene().objects.filter((o) => o.id !== a.id);
        scene().camera = (scene().camera || []).filter(
          (c) => c.target !== a.id,
        );
        objectId = null;
      });
    } else if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      let n = e.shiftKey ? 10 : 1;
      change(() => {
        a.x += e.key === "ArrowRight" ? n : e.key === "ArrowLeft" ? -n : 0;
        a.y += e.key === "ArrowDown" ? n : e.key === "ArrowUp" ? -n : 0;
      });
    }
  }
});
$("saveBtn").onclick = () => save().catch((e) => status(e.message));
$("projects").onchange = (e) =>
  loadProject(e.target.value).catch((e) => status(e.message));
$("newProject").onclick = async () => {
  try {
    if (dirty) await save();
    let title = prompt("New film title", "Untitled composition");
    if (title == null) return;
    const n = await api("/api/new", "POST", { title });
    await loadProject(n.id);
  } catch (e) {
    status(e.message);
  }
};
$("importBoard").onclick = () => $("importFile").click();
$("importFile").onchange = async (e) => {
  try {
    if (!e.target.files[0]) return;
    if (dirty) await save();
    let b = JSON.parse(await e.target.files[0].text());
    let n = await api("/api/import", "POST", b);
    await loadProject(n.id);
    status("Storyboard imported");
  } catch (e) {
    status(e.message);
  } finally {
    e.target.value = "";
  }
};
$("dismissAnswer").onclick = () => ($("agentAnswer").hidden = true);
function openJob(j) {
  if (j.kind === "agent") $("agentAnswer").hidden = true;
  job = j;
  $("jobLog").textContent = j.log || "Starting " + j.kind + "…";
  $("jobResult").innerHTML = "";
  status(j.kind + " running");
  poll(j.id);
}
async function poll(jid) {
  try {
    let j = await api("/api/job?id=" + jid);
    job = j;
    $("jobLog").textContent = j.log || "Working…";
    if (
      j.status === "running" ||
      j.status === "muxing" ||
      j.status === "encoding"
    ) {
      status(
        j.kind +
          " running · " +
          Math.round((Date.now() - j.started) / 1000) +
          "s",
      );
      return setTimeout(() => poll(jid), 1500);
    }
    if (j.status === "cancelled") {
      status("Cancelled");
      $("jobLog").textContent = "Cancelled";
      return;
    }
    const reply = answer(j);
    if (reply) {
      if (j.project === p.id) {
        $("agentAnswer").querySelector("p").textContent = reply;
        $("agentAnswer").hidden = false;
        $("agentAnswer").scrollIntoView({ block: "nearest" });
        $("jobLog").textContent = reply;
        status("AI answered · no changes made");
      }
      return;
    }
    if (j.status === "failed") {
      status(j.kind + " failed · see log");
      if (!$("jobDialog").open) $("jobDialog").showModal();
      $("jobLog").scrollTop = $("jobLog").scrollHeight;
      return;
    }
    status(j.kind + " complete");
    if (j.projectUpdated && j.project === p.id) {
      await loadProject(p.id);
      status("Narration updated");
    }
    if (j.url) {
      $("jobResult").innerHTML =
        '<a target="_blank" href="' +
        esc(j.url) +
        '">Open ' +
        esc(j.kind) +
        " output ↗</a>";
      window.open(j.url, "_blank");
    }
    if (j.changes && j.project === p.id) {
      art.clearDraft();
      proposal = j;
      renderChanges();
      $("proposal").hidden = false;
      $("proposalSummary").textContent = j.summary;
      $("proposal").scrollIntoView({ block: "nearest" });
      status("Agent proposal ready — review and apply");
    }
  } catch (e) {
    status(e.message);
  }
}
$("boardBtn").onclick = async () => {
  try {
    await save();
    status("Capturing storyboard stills");
    const stills = await boardStills(p);
    openJob(
      await api("/api/board", "POST", {
        id: p.id,
        revision: p.revision,
        stills,
      }),
    );
    $("jobDialog").showModal();
  } catch (e) {
    status(e.message);
  }
};
$("exportBtn").onclick = async () => {
  try {
    await save();
    pause();
    $("exportBtn").disabled = true;
    $("jobLog").textContent = "Capturing frames in the browser…";
    if (!$("jobDialog").open) $("jobDialog").showModal();
    const preset = $("quality").value;
    exportControl = new AbortController();
    const j =
      preset !== "browser"
        ? await api("/api/export", "POST", {
            id: p.id,
            revision: p.revision,
            preset,
          })
        : await exportBrowser(
            p,
            (n, total) => {
              const msg =
                "Rendering " +
                n +
                " / " +
                total +
                " frames · " +
                Math.round((n / total) * 100) +
                "%";
              $("jobLog").textContent = msg;
              status(msg);
            },
            exportControl.signal,
          );
    openJob(j);
  } catch (e) {
    status(e.message);
    $("jobLog").textContent = e.message;
  } finally {
    exportControl = null;
    $("exportBtn").disabled = false;
  }
};
$("logBtn").onclick = () => $("jobDialog").showModal();
$("closeLog").onclick = () => $("jobDialog").close();
$("cancelJob").onclick = async () => {
  if (exportControl) exportControl.abort();
  else if (job && job.status === "running")
    await api("/api/cancel", "POST", { id: job.id });
};
function scope() {
  const kind = $("scope").value;
  const value =
    kind === "project"
      ? { kind }
      : kind === "scene"
        ? { kind, sceneId }
        : { kind, sceneId, objectId };
  checkScope(p, value);
  return value;
}
const art = setupArt(() => ({
  project: p,
  sceneId,
  time: t,
  scope: scope(),
  dirty,
}));
$("artOpen").onclick = async () => {
  try {
    pause();
    await save();
    art.open();
  } catch (e) {
    status(e.message);
  }
};
const refine = (data) => {
  try {
    art.refine(data);
    status("Review the next pass, then save a brief or run the AI agent.");
  } catch (e) {
    status(e.message);
  }
};
async function requestAgent(run) {
  try {
    pause();
    const request = $("request").value.trim(),
      target = scope(),
      projectId = p.id,
      direction = art.payload();
    if (run && !request) {
      status("Ask a question or describe a change first.");
      $("request").focus();
      return;
    }
    if (run) {
      const count = direction.images.length;
      const attachment = count
        ? " and " + count + (count === 1 ? " image" : " images")
        : "";
      const message =
        "Run the AI agent on " +
        $("scopeDisplay").textContent +
        "?\n\nThis sends your request, project context, art direction" +
        attachment +
        " to your AI provider and may use your plan allowance." +
        (direction.images.some((image) => image.kind !== "reference")
          ? " Frames include the entire scene."
          : "") +
        "\n\nYou can review all changes before applying them.";
      if (!confirm(message)) return;
    }
    await save();
    if (dirty || projectId !== p.id || stable(target) !== stable(scope()))
      throw Error("Selection changed. Review the scope again.");
    const result = await api(run ? "/api/agent" : "/api/agent/brief", "POST", {
      id: p.id,
      revision: p.revision,
      confirmed: run,
      direction,
      request,
      scope: target,
    });
    if (run) openJob(result);
    else {
      await navigator.clipboard.writeText(result.brief).catch(() => {});
      status("Brief saved to agent-task.md");
    }
  } catch (e) {
    status(e.message);
  }
}
function renderChanges() {
  $("changes").innerHTML = proposal.changes
    .map(
      (op, i) =>
        '<label><input type="checkbox" checked data-op="' +
        i +
        '"> ' +
        esc([op.kind, op.sceneId, op.objectId].join(" ")) +
        "<small>" +
        esc(JSON.stringify(op.values)) +
        "</small></label>",
    )
    .join("");
}
function selectedChanges() {
  return [...$("changes").querySelectorAll(":checked")].map(
    (el) => proposal.changes[+el.dataset.op],
  );
}
function candidate() {
  if (
    !proposal ||
    proposal.project !== p.id ||
    proposal.revision !== p.revision ||
    dirty
  )
    throw Error("Project changed. Generate a new proposal.");
  const ops = selectedChanges();
  return applyOperations(p, ops, proposal.scope);
}
$("compare").onclick = () => {
  try {
    pause();
    const after = candidate();
    openReview(
      p,
      after,
      { ...proposal, changes: selectedChanges() },
      t,
      refine,
    );
  } catch (e) {
    status(e.message);
  }
};
$("reviewComposition").onclick = () => {
  pause();
  openReview(p, p, null, t, refine);
};
$("briefBtn").onclick = () => requestAgent(false);
$("agentBtn").onclick = () => requestAgent(true);
$("applyProposal").onclick = () => {
  try {
    const q = candidate();
    change(() => (p = q));
    $("discardProposal").click();
    status("Applied · undo available");
  } catch (e) {
    status(e.message);
  }
};
$("discardProposal").onclick = () => {
  art.clearDraft();
  proposal = null;
  $("proposal").hidden = true;
  status("Proposal discarded");
};
window.addEventListener("beforeunload", (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});
function markers(a, s) {
  return (a.keys || [])
    .map(
      (k) =>
        '<button title="Key at ' +
        k.time +
        's" class="point" data-layer-id="' +
        a.id +
        '" data-point="' +
        k.time +
        '" style="left:' +
        (100 * k.time) / s.duration +
        '%"></button>',
    )
    .join("");
}
function keyEditor(a) {
  const time = +(
    t - startOf(scene()) >= scene().duration - 0.0011
      ? scene().duration
      : clamp(t - startOf(scene()), 0, scene().duration)
  ).toFixed(3);
  const key = a.keys?.find((k) => Math.abs(k.time - time) < 0.001);
  const value = key || { ...pose(a, time), ease: "smooth", time };
  return (
    '<details class="keys" ' +
    (a.keys?.length ? "open" : "") +
    "><summary>Keyframes · " +
    (a.keys?.length || 0) +
    '</summary><div class="form-grid">' +
    Object.entries({
      time: "Time (s)",
      dx: "Offset X",
      dy: "Offset Y",
      scale: "Scale",
      angle: "Angle (°)",
      opacity: "Opacity",
      ...(a.type === "path" ? { reveal: "Stroke progress" } : {}),
    })
      .map(
        ([k, label]) =>
          '<div class="field"><label>' +
          label +
          '<input type="number" step="any" data-key-field="' +
          k +
          '" value="' +
          Number(value[k].toFixed(4)) +
          '"></label></div>',
      )
      .join("") +
    '<div class="field wide"><label>Easing into key<select id="easing">' +
    easings
      .map(
        (e) =>
          "<option " +
          (value.ease === e ? "selected" : "") +
          ">" +
          e +
          "</option>",
      )
      .join("") +
    '</select></label></div></div><div class="row"><button id="openCurve">Edit easing curve</button></div><div class="row"><button id="setKey">Set key</button><button id="deleteKey">Delete key</button></div><div class="keylist">' +
    (a.keys || [])
      .map(
        (k) =>
          '<button data-jump="' +
          k.time +
          '">' +
          Number(k.time.toFixed(3)) +
          "s</button>",
      )
      .join("") +
    "</div></details>"
  );
}
$("inspector").addEventListener("click", (e) => {
  const a = obj(),
    s = scene(),
    k = e.target.id;
  if (!a) return;
  if (e.target.dataset.jump) {
    pause();
    seek(startOf(s) + Number(e.target.dataset.jump));
    renderInspector();
    return;
  }

  if (
    ["openCurve", "editPath", "tracePath", "setKey", "deleteKey"].includes(k)
  ) {
    if (ancestorLocked(s, a)) {
      status("Unlock this layer before editing");
      return;
    }
    pause();
    if (k === "editPath") {
      openPath(a, (values) => edit(values));
      return;
    }
    if (k === "tracePath") {
      const begin = a.in ?? 0,
        end = a.out ?? s.duration,
        finish = Math.min(end, begin + 1.5);
      const keys = clone(a.keys ?? []);
      for (const time of [begin, finish]) {
        if (!keys.some((key) => key.time === time))
          keys.push({ ...pose(a, time), time, ease: "smooth" });
      }
      for (const key of keys)
        key.reveal = clamp((key.time - begin) / (finish - begin), 0, 1);
      edit({ keys: keys.sort((x, y) => x.time - y.time) });
      return;
    }
    const key = { ease: $("easing").value };
    for (const field of document.querySelectorAll("[data-key-field]"))
      key[field.dataset.keyField] = field.valueAsNumber;
    if (!Number.isFinite(key.time) || key.time < 0 || key.time > s.duration) {
      status("Choose a time inside this scene");
      return;
    }
    const previous = a.keys?.find((o) => Math.abs(o.time - key.time) < 0.0005);
    if (previous?.curves) key.curves = clone(previous.curves);
    if (key.ease === "bezier")
      key.curve = previous?.curve || [0.33, 0, 0.67, 1];
    const commit = (overrides = {}) => {
      const keys = (a.keys || []).filter((o) => o !== previous);
      if (k !== "deleteKey") keys.push({ ...key, ...overrides });
      const time = startOf(scene()) + Math.min(s.duration - 0.001, key.time);
      edit({ keys: keys.sort((a, b) => a.time - b.time) });
      seek(time);
      renderInspector();
    };
    if (k === "openCurve") {
      if (key.time === 0) {
        status("Choose a time after 0s to edit the incoming curve");
        return;
      }
      openCurve(key, a.type === "path", commit);
    } else commit();
    return;
  }
  if (ancestorLocked(s, a)) return;
  if (k === "raise" || k === "lower")
    change(() => {
      const i = s.objects.indexOf(a),
        step = k === "raise" ? 1 : -1;
      let j = i + step;
      while (s.objects[j] && s.objects[j].parent !== a.parent) j += step;
      if (s.objects[j]) [s.objects[i], s.objects[j]] = [s.objects[j], a];
    });
  if (k === "linkCopy" || k === "carry")
    change(() => {
      const dest = k === "carry" ? p.scenes[p.scenes.indexOf(s) + 1] : s;
      if (!dest) throw Error("Add the next scene first");
      if (a.type === "group")
        throw Error(
          "Link a child layer or duplicate the scene to copy a group",
        );
      a.component ??= "link-" + id();
      const copy = {
        ...clone(a),
        id: "obj-" + id(),
        x: a.x + (dest === s ? 32 : 0),
        y: a.y + (dest === s ? 32 : 0),
      };
      if (dest !== s) {
        delete copy.parent;
        retime({ duration: s.duration, objects: [copy] }, dest.duration);
      }
      dest.objects.push(copy);
      objectId = copy.id;
      sceneId = dest.id;
      if (dest !== s) t = startOf(dest);
    });
  if (k === "publish")
    change(() => {
      const ops = [];
      for (const sc of p.scenes)
        for (const o of sc.objects)
          if (
            o !== a &&
            o.component === a.component &&
            !ancestorLocked(sc, o)
          ) {
            const values = Object.fromEntries(
              [
                "text",
                "sub",
                "fontSize",
                "fill",
                "color",
                "weight",
                "align",
                "radius",
                "src",
                "contours",
                "strokeWidth",
                "filled",
              ]
                .filter((f) => a[f] !== undefined)
                .map((f) => [f, a[f]]),
            );
            ops.push({ kind: "edit", sceneId: sc.id, objectId: o.id, values });
          }
      if (ops.length) p = applyOperations(p, ops);
    });
});
$("ratio").onchange = (e) =>
  change(() => {
    const [w, h] = dimensions(p);
    p.ratio = e.target.value;
    const [nw, nh] = dimensions(p),
      x = nw / w,
      y = nh / h;
    for (const s of p.scenes)
      for (const a of s.objects) {
        a.x *= x;
        a.y *= y;
        a.w = Math.max(10, a.w * x);
        a.h = Math.max(10, a.h * y);
        a.fontSize = clamp(a.fontSize * Math.min(x, y), 12, 180);
        for (const k of a.keys || []) {
          k.dx *= x;
          k.dy *= y;
        }
      }
  });
$("historyBtn").onclick = async () => {
  try {
    await save();
    const revs = await api("/api/history?id=" + p.id);
    $("revisionList").innerHTML =
      revs
        .map((n) => '<button data-rev="' + n + '">Restore r' + n + "</button>")
        .join("") || "No earlier revisions yet.";
    $("revisions").showModal();
  } catch (e) {
    status(e.message);
  }
};
$("doneHistory").onclick = () => $("revisions").close();
$("revisionList").onclick = async (e) => {
  if (
    e.target.dataset.rev == null ||
    !confirm(
      "Restore this composition as a new revision? The current revision will be retained.",
    )
  )
    return;
  try {
    await api("/api/restore", "POST", {
      id: p.id,
      revision: p.revision,
      from: +e.target.dataset.rev,
    });
    $("revisions").close();
    await loadProject(p.id);
  } catch (err) {
    status(err.message);
  }
};
$("examples").onchange = async (e) => {
  try {
    if (!e.target.value) return;
    await save();
    const copy = await api("/api/example", "POST", { kind: e.target.value });
    await loadProject(copy.id);
  } catch (err) {
    status(err.message);
  } finally {
    e.target.value = "";
  }
};
await refreshProjects();
if (!$("projects").value) throw Error("No local project available");
const projectId =
  new URLSearchParams(location.search).get("project") || $("projects").value;
await loadProject(projectId);

$("generateVoice").onclick = async () => {
  try {
    if (
      !confirm(
        "Generate local Australian English narration from the current scene scripts? The existing voice is backed up.",
      )
    )
      return;
    await save();
    openJob(
      await api("/api/narrate", "POST", { id: p.id, revision: p.revision }),
    );
    if (!$("jobDialog").open) $("jobDialog").showModal();
  } catch (e) {
    status(e.message);
  }
};
$("uploadVoice").onclick = () => $("voiceFile").click();
$("voiceFile").onchange = async (e) => {
  try {
    const f = e.target.files[0];
    if (!f) return;
    await save();
    const data = await new Promise((ok, no) => {
      const r = new FileReader();
      r.onload = () => ok(r.result.split(",")[1]);
      r.onerror = no;
      r.readAsDataURL(f);
    });
    p = await api("/api/voice", "POST", {
      id: p.id,
      revision: p.revision,
      data,
    });
    await loadProject(p.id);
    status("Narration imported");
  } catch (e) {
    status(e.message);
  } finally {
    e.target.value = "";
  }
};
