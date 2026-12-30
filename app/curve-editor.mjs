import { progress, validCurve } from "./motion.mjs";
const presets = {
  Linear: [0, 0, 1, 1],
  Smooth: [0.33333, 0, 0.66667, 1],
  Accelerate: [1 / 3, 0, 2 / 3, 0],
  Decelerate: [1 / 3, 1, 2 / 3, 1],
  Spring: [0.25, 1.55, 0.55, 1],
  Anticipate: [0.4, -0.5, 0.75, 1],
};
export function openCurve(key, allowReveal, onCommit) {
  const d = document.createElement("dialog");
  d.className = "workbench curve-dialog";
  d.innerHTML = `<header><div><div class="eyebrow">MOTION GRAPH</div><h2>Ease into this key</h2></div><div class="actions"><button id="curveCancel">Cancel</button><button class="primary" id="curveApply">Use curves</button></div></header>
 <div class="curve-layout"><div><svg id="curveGraph" viewBox="0 0 480 350" aria-label="Cubic Bézier graph"></svg>
 <div class="probe"><i></i></div><div class="actions"><button id="audition">Play curve</button><input id="curvePlayhead" aria-label="Test easing" type="range" min="0" max="1000" value="500"><output id="curveValue"></output></div></div>
 <aside><label>Property<select id="curveChannel"><option value="all">Shared easing</option><option value="dx">Position X</option><option value="dy">Position Y</option><option value="angle">Rotation</option><option value="scale">Scale</option><option value="opacity">Opacity</option>${allowReveal ? '<option value="reveal">Stroke progress</option>' : ""}</select></label>
 <div id="curvePresets">${Object.keys(presets)
   .map((k) => "<button>" + k + "</button>")
   .join("")}</div>
 <h3>Outgoing handle</h3><div class="pair"><label>Time<input id="cx1" type="number" min="0" max="1" step=".01"></label><label>Value<input id="cy1" type="number" min="-2" max="3" step=".01"></label></div>
 <h3>Incoming handle</h3><div class="pair"><label>Time<input id="cx2" type="number" min="0" max="1" step=".01"></label><label>Value<input id="cy2" type="number" min="-2" max="3" step=".01"></label></div>
 <button id="inheritCurve">Use shared easing</button><p id="curveInfo" class="hint"></p></aside></div>`;
  document.body.append(d);
  const $ = (id) => d.querySelector("#" + id),
    graph = $("curveGraph"),
    selector = $("curveChannel");
  const fields = ["cx1", "cy1", "cx2", "cy2"].map($);
  const tracks = structuredClone(key.curves || {});
  const preset =
    {
      linear: "Linear",
      smooth: "Smooth",
      "ease-in": "Accelerate",
      "ease-out": "Decelerate",
    }[key.ease] || "Smooth";
  let shared = key.curve?.slice() || presets[preset].slice(),
    custom = key.ease === "bezier",
    drag = null,
    raf = 0,
    span = 1.5;
  const active = () => tracks[selector.value] || shared;
  const easing = () => (tracks[selector.value] || custom ? "bezier" : key.ease);
  const sample = (t) => progress(t, easing(), active());
  const x = (v) => 45 + 390 * v,
    y = (v) => 168 - ((v - 0.5) * 284) / span;
  const limit = (v, i) => Math.min(i % 2 ? 3 : 1, Math.max(i % 2 ? -2 : 0, v));
  function set(curve) {
    if (!validCurve(curve)) return;
    if (selector.value === "all") {
      shared = curve;
      custom = true;
    } else tracks[selector.value] = curve;
    paint();
  }
  function paint() {
    const v = active(),
      q = +$("curvePlayhead").value / 1000,
      r = sample(q);
    if (drag === null)
      span = Math.max(
        1.5,
        2.15 * Math.max(Math.abs(v[1] - 0.5), Math.abs(v[3] - 0.5)),
      );
    const px = x(q),
      py = y(r);
    const segments = [];
    for (let i = 0; i <= 100; i++)
      segments.push((i ? "L" : "M") + x(i / 100) + " " + y(sample(i / 100)));
    const points = [
      [0, 0],
      [v[0], v[1]],
      [v[2], v[3]],
      [1, 1],
    ];
    const line = (a, b, color) =>
      '<line x1="' +
      x(a[0]) +
      '" y1="' +
      y(a[1]) +
      '" x2="' +
      x(b[0]) +
      '" y2="' +
      y(b[1]) +
      '" stroke="' +
      color +
      '"/>';
    let content = "";
    for (let i = 0; i <= 4; i++) {
      const f = i / 4;
      content +=
        line([f, 0], [f, 1], "#404048") +
        line([0, f], [1, f], "#404048") +
        '<text text-anchor="end" x="38" y="' +
        (y(f) + 4) +
        '">' +
        i * 25 +
        '%</text><text text-anchor="middle" x="' +
        x(f) +
        '" y="334">' +
        i * 25 +
        "%</text>";
    }
    content +=
      line([0, 0], [1, 1], "#636370") +
      line(points[0], points[1], "#ffbf72") +
      line(points[2], points[3], "#baabff") +
      '<path fill="none" stroke="#b8c8ff" stroke-width="3" d="' +
      segments.join(" ") +
      '"/>' +
      line([q, 0], [q, r], "#aabfff") +
      '<circle r="4" fill="white" cx="' +
      px +
      '" cy="' +
      py +
      '"/>';
    for (let i of [1, 2])
      content +=
        '<circle data-control="' +
        i +
        '" r="9" fill="' +
        (i === 1 ? "#ffbf72" : "#baabff") +
        '" cx="' +
        x(points[i][0]) +
        '" cy="' +
        y(points[i][1]) +
        '"/>';
    graph.innerHTML = content;
    fields.forEach((f, i) => {
      if (document.activeElement !== f || drag !== null)
        f.value = +v[i].toFixed(5);
    });
    $("curveValue").textContent =
      Math.round(q * 100) + "% → " + Math.round(r * 100) + "%";
    d.querySelector(".probe i").style.left =
      50 + ((r - 0.5) * 100) / span + "%";
    $("inheritCurve").disabled = !tracks[selector.value];
    const count = Object.keys(tracks).length;
    $("curveInfo").textContent =
      (tracks[selector.value]
        ? "Independent curve. "
        : "Shared " + easing() + ". ") +
      count +
      " independent " +
      (count === 1 ? "channel" : "channels") +
      ". Drag handles beyond the grid for anticipation or overshoot.";
  }
  graph.onpointerdown = (e) => {
    if (!e.target.dataset.control) return;
    drag = (+e.target.dataset.control - 1) * 2;
    graph.setPointerCapture(e.pointerId);
  };
  graph.onpointermove = (e) => {
    if (drag === null) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
        graph.getScreenCTM().inverse(),
      ),
      c = active().slice();
    c[drag] = limit((p.x - 45) / 390, 0);
    c[drag + 1] = limit(0.5 + ((168 - p.y) * span) / 284, 1);
    set(c);
  };
  graph.onlostpointercapture = graph.onpointerup = () => {
    drag = null;
    paint();
  };
  fields.forEach(
    (f, i) =>
      (f.onchange = () => {
        const c = active().slice();
        if (Number.isFinite(f.valueAsNumber)) c[i] = limit(f.valueAsNumber, i);
        f.value = c[i];
        set(c);
      }),
  );
  $("curvePresets").onclick = (e) => {
    if (e.target.matches("button")) set(presets[e.target.textContent].slice());
  };
  $("inheritCurve").onclick = () => {
    delete tracks[selector.value];
    paint();
  };
  selector.onchange = paint;
  $("curvePlayhead").oninput = () => {
    cancelAnimationFrame(raf);
    paint();
  };
  $("audition").onclick = () => {
    cancelAnimationFrame(raf);
    const start = performance.now();
    function tick(now) {
      const dt = Math.min(1, (now - start) / 1400);
      $("curvePlayhead").value = dt * 1000;
      paint();
      if (dt < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
  };
  $("curveApply").onclick = () => {
    onCommit({
      ease: custom ? "bezier" : key.ease,
      ...(custom ? { curve: shared } : {}),
      curves: tracks,
    });
    d.close();
  };
  $("curveCancel").onclick = () => d.close();
  d.onkeydown = (e) => e.stopPropagation();
  d.onclose = () => {
    cancelAnimationFrame(raf);
    d.remove();
  };
  d.showModal();
  paint();
}
