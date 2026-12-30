import { placePreset, presets, saveMotion } from "./timing.mjs";
import { compile, esc } from "./scene.mjs";
import { dimensions, checkMotion, ancestorLocked } from "./motion.mjs";
const storage = "motioncraft-presets-v1";
function saved() {
  try {
    return JSON.parse(localStorage.getItem(storage) || "[]").filter((p) => {
      try {
        if (
          p.category !== "Saved" ||
          typeof p.name !== "string" ||
          p.keys?.length < 2 ||
          p.keys?.[0].time !== 0 ||
          p.keys.at(-1).time !== 1
        )
          return false;
        checkMotion({ duration: 1, objects: [{ id: "test", keys: p.keys }] });
        return true;
      } catch {
        return false;
      }
    });
  } catch {
    return [];
  }
}
export function openLibrary(project, scene, selected, primary, time, commit) {
  const d = document.createElement("dialog");
  d.id = "library";
  const eligible = scene.objects.filter((a) => !ancestorLocked(scene, a));
  let ids = selected.length
    ? [...selected]
    : eligible.slice(0, 1).map((a) => a.id);
  const base = scene.objects.find((a) => a.id === primary) || eligible[0];
  let mine = saved(),
    style = presets[0],
    raf,
    pass,
    version = 0;
  const [w, h] = dimensions(project);
  d.innerHTML = `<header><div><span class="eyebrow">ANIMATION</span><h2>Motion presets</h2></div><button id="libCancel">Cancel</button></header>
 <div class="libBody"><aside id="libItems"></aside><section>
 <label>Apply to<select id="libTarget"></select></label>
 <div class="libStage"><iframe title="Preset preview"></iframe></div>
 <div class="libRow"><button id="libReplay">▶ Replay</button><input type="range" min="0" max="1000" value="0" id="libSeek" aria-label="Scrub motion preview"><output id="libTime"></output></div>
 <div class="libFields"><label>Start (s)<input id="libStart" type="number" min="0" step=".01"></label><label>Duration (s)<input id="libDuration" type="number" min=".04" step=".05"></label><label>Stagger (s)<input id="libGap" type="number" min="0" step=".01" value="0"></label></div>
 <div id="libMessage" role="status"></div>
 <div class="libRow"><button id="libSave">Save layer motion</button><button id="libRemove">Remove preset</button><button id="libApply" class="primary">Apply motion</button></div>
 </section></div>`;
  document.body.append(d);
  const $ = (id) => d.querySelector("#" + id),
    frame = d.querySelector("iframe");
  frame.style.aspectRatio = w + "/" + h;
  const target = $("libTarget");
  if (selected.length > 1)
    target.add(
      new Option(selected.length + " selected · in selection order", ""),
    );
  for (const a of eligible)
    target.add(
      new Option((a.text || a.type).slice(0, 44) + " · " + a.id, a.id),
    );
  target.value = ids.length > 1 ? "" : ids[0] || "";
  if (!target.selectedOptions.length) ids = [];
  const source = () =>
    scene.objects.find((a) => a.id === (ids.length === 1 ? ids[0] : primary));
  const info = (msg) => ($("libMessage").textContent = msg);
  const all = () => [...presets, ...mine];
  function list() {
    let last = "";
    $("libItems").innerHTML = all()
      .map((p, i) => {
        const header =
          last !== p.category ? "<h3>" + esc(p.category) + "</h3>" : "";
        last = p.category;
        return (
          header +
          '<button data-preset="' +
          i +
          '" aria-pressed="' +
          (p === style) +
          '">' +
          esc(p.name) +
          "</button>"
        );
      })
      .join("");
    $("libRemove").hidden = !mine.includes(style);
  }
  function defaultTiming() {
    const layers = scene.objects.filter((a) => ids.includes(a.id));
    const lo = Math.max(0, ...layers.map((a) => a.in || 0)),
      hi = Math.min(
        scene.duration,
        ...layers.map((a) => a.out ?? scene.duration),
      );
    const duration = Math.min(
      hi - lo,
      style.category === "Sequence" ? 2.4 : 0.75,
    );
    $("libDuration").value = Math.max(0.04, duration)
      .toFixed(4)
      .replace(/0+$/, "")
      .replace(/\.$/, "");
    $("libStart").value = +Math.max(
      lo,
      style.category === "Exit" ? hi - duration : Math.min(time, hi - duration),
    ).toFixed(4);
    $("libGap").disabled = ids.length < 2;
    $("libGap").value = 0;
    $("libSave").disabled = (source()?.keys?.length || 0) < 2;
    $("libSave").title =
      "Save the active layer’s current keys as a reusable motion in this browser";
  }
  const paint = (t) => {
    if (!pass) return;
    frame.contentWindow?.renderAt?.(t);
    $("libTime").value = t.toFixed(2) + "s";
    $("libSeek").value = ((t - pass.start) / pass.span) * 1000;
  };
  function replay() {
    cancelAnimationFrame(raf);
    if (!pass) return;
    const start = performance.now();
    const tick = (now) => {
      const elapsed = Math.min(pass.span, (now - start) / 1000);
      paint(pass.start + elapsed);
      if (elapsed < pass.span) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(raf);
    pass = null;
    const token = ++version;
    $("libApply").disabled =
      $("libReplay").disabled =
      $("libSeek").disabled =
        true;
    try {
      const at = $("libStart").valueAsNumber,
        duration = $("libDuration").valueAsNumber,
        gap = $("libGap").valueAsNumber;
      const result = placePreset(scene, ids, style, at, duration, gap);
      const html = compile(
        { ...project, scenes: [result.scene] },
        "/render/" + project.id + "/",
      );
      const end = Math.min(
        scene.duration,
        at + duration + (ids.length - 1) * gap + 0.25,
      );
      const start = Math.max(0, at - 0.12);
      info(
        style.name +
          " · " +
          ids.length +
          " layer" +
          (ids.length === 1 ? "" : "s") +
          " · " +
          result.replaced +
          " keys and " +
          result.entrances +
          " entrances replaced. Keys outside the interval stay editable.",
      );
      frame.style.visibility = "hidden";
      frame.onload = async () => {
        const win = frame.contentWindow;
        if (!win?.renderAt || token !== version) return;
        await win.document.fonts.ready;
        if (!d.open || token !== version) return;
        frame.style.visibility = "visible";
        pass = { scene: result.scene, start, span: end - start, at };
        $("libApply").disabled =
          $("libReplay").disabled =
          $("libSeek").disabled =
            false;
        if (matchMedia("(prefers-reduced-motion: reduce)").matches)
          paint(at + duration * 0.5);
        else replay();
      };
      frame.srcdoc = html;
    } catch (e) {
      frame.style.visibility = "hidden";
      info(e.message);
    }
  }
  target.onchange = () => {
    ids = target.value ? [target.value] : [...selected];
    defaultTiming();
    update();
  };
  $("libItems").onclick = (e) => {
    if (e.target.dataset.preset === undefined) return;
    style = all()[+e.target.dataset.preset];
    list();
    defaultTiming();
    update();
  };
  $("libSave").onclick = () => {
    const name = prompt(
      "Name this layer’s existing motion for reuse in this browser",
    );
    if (!name) return;
    try {
      const item = saveMotion(source(), name);
      const next = [...mine, item];
      localStorage.setItem(storage, JSON.stringify(next));
      mine = next;
      style = item;
      list();
      defaultTiming();
      update();
      $("libItems").scrollTop = $("libItems").scrollHeight;
    } catch (e) {
      info(e.message);
    }
  };
  $("libRemove").onclick = () => {
    if (
      !mine.includes(style) ||
      !confirm("Remove this saved preset from this browser?")
    )
      return;
    const next = mine.filter((p) => p !== style);
    localStorage.setItem(storage, JSON.stringify(next));
    mine = next;
    style = presets[0];
    list();
    defaultTiming();
    update();
  };
  for (const id of ["libStart", "libDuration", "libGap"])
    $(id).oninput = update;
  $("libSeek").oninput = () => {
    cancelAnimationFrame(raf);
    if (pass) paint(pass.start + (pass.span * $("libSeek").value) / 1000);
  };
  $("libReplay").onclick = replay;
  $("libApply").onclick = () => {
    if (pass) {
      commit(pass.scene, ids, pass.at);
      d.close();
    }
  };
  $("libCancel").onclick = () => d.close();
  d.onclose = () => {
    version++;
    cancelAnimationFrame(raf);
    d.remove();
  };
  d.showModal();
  list();
  defaultTiming();
  update();
}
