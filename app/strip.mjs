import { peaks, anchors, snapTime, clipStart, shiftClips } from "./timing.mjs";
import { ancestorLocked } from "./motion.mjs";
import { esc } from "./scene.mjs";

export function timeline({ current, seekLocal, select, move, pause, notify }) {
  const $ = (id) => document.getElementById(id),
    tracks = $("tracks"),
    view = $("trackView");
  let zoom = 1,
    active = null,
    wave,
    loading = 0,
    scrubbing = null;
  const fps = () => ($("quality").value === "full" ? 30 : 24);
  const extent = () => tracks.querySelector(".ruler")?.clientWidth || 1;
  const activeScope = () => current().scene;
  function drawWave() {
    const c = $("waveform");
    if (!c || !wave) return;
    const { scene, start } = current(),
      w = Math.min(12000, Math.max(128, Math.ceil(extent()))),
      h = 36;
    const points = peaks(wave.data, wave.rate, start, scene.duration, w);
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#c6b8ef";
    points.forEach((n, i) => {
      const a = Math.min(18, Math.max(1, n * 23));
      ctx.fillRect(i, 18 - a, 1, 2 * a);
    });
    c.dataset.ready = "true";
    c.title = "Narration · click to seek";
  }
  async function loadWave(p) {
    const generation = ++loading;
    wave = null;
    zoom = 1;
    active = null;
    view.scrollLeft = view.scrollTop = 0;
    if (!p.voice) return;
    try {
      const r = await fetch("/render/" + p.id + "/" + p.voice, {
        cache: "no-store",
      });
      if (!r.ok) throw Error("Audio unavailable");
      const audio = await new OfflineAudioContext(1, 1, 12000).decodeAudioData(
        await r.arrayBuffer(),
      );
      if (generation !== loading) return;
      const data = audio.getChannelData(0).slice();
      for (let n = 1; n < audio.numberOfChannels; n++) {
        const channel = audio.getChannelData(n);
        for (let i = 0; i < data.length; i++)
          if (Math.abs(channel[i]) > Math.abs(data[i])) data[i] = channel[i];
      }
      wave = { data, rate: audio.sampleRate };
      drawWave();
    } catch {
      if (generation === loading)
        notify("Waveform unavailable. Check the narration file.");
    }
  }
  function geometry() {
    if (!active) return;
    const s = activeScope();
    const label = view.clientWidth < 480 ? 85 : 120;
    const width = Math.max(64, (view.clientWidth - label - 22) * zoom);
    tracks.style.setProperty("--label", label + "px");
    tracks.style.setProperty("--lane", width + "px");
    const per = width / s.duration;
    const step =
      [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find(
        (v) => per * v >= 54,
      ) || 300;
    let html = "";
    for (let i = 0; i * step < s.duration; i++) {
      const t = i * step;
      html +=
        '<span style="left:' +
        (100 * t) / s.duration +
        '%">' +
        +t.toFixed(3) +
        "s</span>";
    }
    tracks.querySelector(".ruler").innerHTML = html;
    tracks.style.setProperty("--tick", (step * per) / 5 + "px");
    $("zoomReadout").textContent = zoom === 1 ? "Fit" : zoom + "×";
    $("zoomLess").disabled = zoom === 1;
    $("zoomMore").disabled = zoom === 16;
    drawWave();
  }
  new ResizeObserver(geometry).observe(view);
  function updateClock(local, follow) {
    const s = activeScope(),
      f = local / s.duration;
    tracks.style.setProperty("--time", Math.max(0, Math.min(1, f)) * 100 + "%");
    if (document.activeElement !== $("sceneSeconds"))
      $("sceneSeconds").value = local.toFixed(3);
    if (follow && zoom > 1) {
      const pos = f * extent(),
        available = extent() / zoom;
      if (pos < view.scrollLeft || pos > view.scrollLeft + available - 6)
        view.scrollLeft = Math.max(0, pos - available * 0.18);
    }
  }
  function setZoom(value) {
    zoom = Math.max(1, Math.min(16, value));
    geometry();
    const w = extent();
    view.scrollLeft = Math.max(
      0,
      (w * current().local) / activeScope().duration - w / (zoom * 2),
    );
  }
  $("zoomLess").onclick = () => setZoom(zoom / 2);
  $("zoomMore").onclick = () => setZoom(zoom * 2);
  $("zoomReadout").onclick = () => setZoom(1);
  $("snap").onclick = () => {
    const on = $("snap").getAttribute("aria-pressed") !== "true";
    $("snap").setAttribute("aria-pressed", String(on));
    notify(
      on
        ? "Snap to frames, keys and cues. Hold Alt to bypass."
        : "Snapping off",
    );
  };
  $("expandTimeline").onclick = () => {
    const state = $("timeline").classList.toggle("expanded");
    $("expandTimeline").setAttribute("aria-pressed", String(state));
    $("expandTimeline").textContent = state ? "Collapse" : "Expand";
  };
  function step(n) {
    const c = current();
    seekLocal((Math.round(c.local * fps()) + n) / fps());
  }
  $("frameBack").onclick = () => step(-1);
  $("frameForward").onclick = () => step(1);
  $("sceneSeconds").onchange = (e) => {
    const v = e.target.valueAsNumber;
    e.target.blur();
    if (Number.isFinite(v)) seekLocal(v);
    else updateClock(current().local);
  };
  $("sceneSeconds").onkeydown = (e) => {
    if (e.key === "Enter") e.target.blur();
  };
  const snap = (t, points, width, bypass) =>
    bypass || $("snap").getAttribute("aria-pressed") === "false"
      ? +t.toFixed(4)
      : snapTime(t, points, width / activeScope().duration, fps());
  function pointer(e) {
    if (!scrubbing) return;
    const { left, width } = scrubbing;
    const s = activeScope();
    seekLocal(
      snap(
        ((e.clientX - left) / width) * s.duration,
        anchors(s, [], null),
        width,
        e.altKey,
      ),
    );
  }
  tracks.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const name = e.target.closest("[data-pick]");
    if (name) {
      pause();
      select(name.dataset.pick, e);
      return;
    }
    const lane = e.target.closest(".track-lane");
    if (!lane || e.target.closest("[data-clip],[data-point],[data-cam]"))
      return;
    e.preventDefault();
    scrubbing = lane.getBoundingClientRect();
    pointer(e);
  });
  window.addEventListener("pointermove", pointer);
  for (const event of ["pointerup", "pointercancel", "blur"])
    window.addEventListener(event, () => (scrubbing = null));
  function decorate() {
    const { scene: s, local, ids } = current();
    if (active !== s.id) {
      view.scrollTop = view.scrollLeft = 0;
      active = s.id;
    }
    const count = ids.length;
    $("presets").textContent = count > 1 ? "Presets · " + count : "Presets";
    $("presets").disabled = !s.objects.length;
    $("sceneSeconds").max = s.duration;
    tracks.insertAdjacentHTML(
      "afterbegin",
      '<div class="track rulerRow"><div class="track-name">' +
        fps() +
        ' fps · Scene</div><div class="track-lane ruler"></div></div>',
    );
    const audio = tracks.querySelector(".clip.audio");
    if (audio)
      audio.outerHTML =
        '<canvas id="waveform" aria-label="Narration waveform"></canvas>';
    for (const lane of tracks.querySelectorAll("[data-lane]")) {
      const id = lane.dataset.lane,
        a = s.objects.find((o) => o.id === id);
      const label = lane.previousElementSibling;
      label.dataset.pick = id;
      label.title = (a.text || a.id) + " · Ctrl or Shift to select more";
      label.classList.toggle("chosen", ids.includes(id));
      lane.querySelector(".clip").classList.toggle("active", ids.includes(id));
      if (ancestorLocked(s, a)) label.prepend("🔒 ");
      const clip = lane.querySelector(".clip");
      clip.title =
        "Drag timing · Ctrl or Shift to select more · Alt bypasses snap";
      clip.style.left = (100 * clipStart(a)) / s.duration + "%";
      clip.style.width =
        (100 * Math.max(0, (a.out ?? s.duration) - clipStart(a))) / s.duration +
        "%";
    }
    geometry();
    updateClock(local, false);
  }
  function dragClip(drag, e) {
    const s = activeScope(),
      base = drag.before.scenes.find((q) => q.id === s.id);
    const target =
      drag.at + ((e.clientX - drag.startX) / drag.width) * s.duration;
    const result = shiftClips(
      base,
      drag.ids,
      snap(target, drag.targets, drag.width, e.altKey) - drag.at,
    );
    for (const layer of result.layers) {
      const i = s.objects.findIndex((x) => x.id === layer.id);
      s.objects[i] = layer;
      const lane = tracks.querySelector('[data-lane="' + layer.id + '"]'),
        el = lane.querySelector(".clip");
      el.style.left = (100 * clipStart(layer)) / s.duration + "%";
      el.style.width =
        (100 * Math.max(0, (layer.out ?? s.duration) - clipStart(layer))) /
          s.duration +
        "%";
      lane
        .querySelectorAll(".point")
        .forEach(
          (k, n) =>
            (k.style.left = (100 * layer.keys[n].time) / s.duration + "%"),
        );
    }
    notify(
      result.layers.length +
        " selected · " +
        (result.delta >= 0 ? "+" : "") +
        result.delta.toFixed(3) +
        " s",
    );
  }
  function nudge(dir) {
    const { scene, ids } = current();
    try {
      const result = shiftClips(scene, ids, dir / fps());
      if (!result.delta) return notify("At scene boundary");
      move(result.layers);
    } catch (e) {
      notify(e.message);
    }
  }
  $("nudgeBack").onclick = () => nudge(-1);
  $("nudgeForward").onclick = () => nudge(1);
  return { loadWave, decorate, updateClock, dragClip, snap, step };
}
