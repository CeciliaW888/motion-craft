import { anchor, pathData, splitSegment, validateVector } from "./vector.mjs";

export function openPath(source, onCommit) {
  const dialog = document.createElement("dialog");
  dialog.className = "workbench path-dialog";
  dialog.innerHTML = `<header><div><div class="eyebrow">VECTOR STUDIO</div><h2>Edit path</h2></div><div class="actions"><button id="pathUndo" title="Undo point change">Undo</button><button id="pathRedo">Redo</button><button id="pathCancel">Cancel</button><button class="primary" id="pathApply">Apply path</button></div></header>
 <div class="path-layout"><div><svg id="pathCanvas" role="img" aria-label="Vector drawing area"></svg><p class="hint">Click to add a point. Drag as you draw to bend the line. Drag a square to move it, or a round handle to change the curve.</p></div>
 <aside><h3>Contour</h3><div class="actions"><select id="contour" aria-label="Select contour"></select><button id="newContour">New</button></div>
 <label><input id="pathClosed" type="checkbox"> Close contour</label>
 <div class="actions"><button id="clearContour">Clear</button><button id="dropContour">Remove</button></div>
 <h3 id="anchorLabel">Anchor</h3><div class="pair"><label>X %<input id="anchorX" type="number" step=".1"></label><label>Y %<input id="anchorY" type="number" step=".1"></label></div>
 <div class="actions"><button id="smoothPoint">Smooth</button><button id="cornerPoint">Corner</button></div>
 <div class="actions"><button id="splitPoint">Split next</button><button id="removePoint">Delete</button></div>
 <h3>Appearance</h3>
 <div class="pair"><label>Stroke<input id="pathInk" type="color"></label><label>Width<input id="pathWidth" type="number" min="0" max="160" step=".5"></label></div>
 <div class="pair"><label><input id="pathFilled" type="checkbox"> Fill</label><input type="color" id="pathFill" aria-label="Path fill"></div>
 <p class="hint" role="alert" id="pathMessage"></p></aside></div>`;
  document.body.append(dialog);
  const $ = (id) => dialog.querySelector("#" + id),
    canvas = $("pathCanvas");
  const w = 800,
    h = Math.round((800 * source.h) / source.w),
    unit = Math.max(w, h) / 800;
  const px = (p, i = 0) => [(p[i] * w) / 1000, (p[i + 1] * h) / 1000];
  let draft = {
    contours: structuredClone(source.contours),
    color: source.color,
    fill: source.fill,
    filled: source.filled,
    strokeWidth: source.strokeWidth,
  };
  let ci = 0,
    pi = 0,
    drag = null,
    undo = [],
    redo = [];
  const c = () => draft.contours[ci],
    point = () => c().points[pi];
  const state = () => structuredClone({ draft, ci, pi });
  function checkpoint() {
    undo.push(state());
    if (undo.length > 80) undo.shift();
    redo = [];
  }
  function restore(from, to) {
    if (!from.length) return;
    to.push(state());
    ({ draft, ci, pi } = from.pop());
    draw();
  }
  const pad = 48 * unit;
  canvas.setAttribute(
    "viewBox",
    [-pad, -pad, w + 2 * pad, h + 2 * pad].join(" "),
  );
  function draw() {
    const active = point();
    const ink = pathData(draft.contours, w, h);
    const html = [
      '<rect x="0" y="0" width="' +
        w +
        '" height="' +
        h +
        '" fill="#f9faf6" rx="2"/>',
      '<path d="' +
        ink +
        '" fill-rule="evenodd" fill="' +
        (draft.filled ? draft.fill : "none") +
        '" stroke="' +
        draft.color +
        '" stroke-width="' +
        (draft.strokeWidth * w) / source.w +
        '" stroke-linecap="round" stroke-linejoin="round"/>',
      '<path d="' +
        pathData([c()], w, h) +
        '" fill="none" stroke="#00a081" stroke-width="' +
        1.5 * unit +
        '" stroke-dasharray="5 4"/>',
    ];
    if (active && active.length === 6)
      for (const i of [2, 4]) {
        const [x, y] = px(active, i),
          [ax, ay] = px(active);
        if (x === ax && y === ay) continue;
        html.push(
          '<line x1="' +
            ax +
            '" y1="' +
            ay +
            '" x2="' +
            x +
            '" y2="' +
            y +
            '" stroke="#127968" stroke-width="' +
            2 * unit +
            '"/><circle data-handle="' +
            i +
            '" cx="' +
            x +
            '" cy="' +
            y +
            '" r="' +
            8 * unit +
            '" fill="#9af0c4" stroke="#0c4e43" stroke-width="' +
            2 * unit +
            '"/>',
        );
      }
    c().points.forEach((p, i) => {
      const [x, y] = px(p);
      html.push(
        '<rect data-anchor="' +
          i +
          '" x="' +
          (x - 7 * unit) +
          '" y="' +
          (y - 7 * unit) +
          '" width="' +
          14 * unit +
          '" height="' +
          14 * unit +
          '" rx="2" fill="' +
          (i === pi ? "#11755e" : "#fff") +
          '" stroke="#162f32" stroke-width="' +
          2 * unit +
          '"/>',
      );
    });
    canvas.innerHTML = html.join("");
    $("contour").innerHTML = draft.contours
      .map((_, i) => '<option value="' + i + '">Path ' + (i + 1) + "</option>")
      .join("");
    $("contour").value = ci;
    $("pathClosed").checked = c().closed;
    $("pathWidth").value = draft.strokeWidth;
    $("pathFilled").checked = draft.filled;
    $("pathInk").value = draft.color;
    $("pathFill").value = draft.fill;
    $("anchorLabel").textContent =
      "Anchor " + (active ? pi + 1 : "–") + " / " + c().points.length;
    for (const [i, id] of ["anchorX", "anchorY"].entries())
      $(id).value = active ? +(active[i] / 10).toFixed(2) : "";
    for (const id of [
      "anchorX",
      "anchorY",
      "smoothPoint",
      "cornerPoint",
      "removePoint",
    ])
      $(id).disabled = !active;
    $("splitPoint").disabled =
      c().points.length < 2 || (!c().closed && pi === c().points.length - 1);
    $("dropContour").disabled = draft.contours.length < 2;
    $("pathUndo").disabled = !undo.length;
    $("pathRedo").disabled = !redo.length;
    const reason = draft.contours.some((c) => c.points.length < 2)
      ? "Draw at least two anchors on each contour."
      : !draft.filled && !draft.strokeWidth
        ? "Set a width or enable fill."
        : "";
    $("pathMessage").textContent = reason;
    $("pathApply").disabled = !!reason;
  }
  function coord(e) {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      canvas.getScreenCTM().inverse(),
    );
    return [pt.x / w, pt.y / h].map((v) =>
      Math.max(0, Math.min(1000, Math.round(v * 10000) / 10)),
    );
  }
  function moveAnchor(q, xy) {
    return q.map((v, i) => v + xy[i % 2] - q[i % 2]);
  }
  canvas.onpointerdown = (e) => {
    if (drag || e.button !== 0) return;
    const { handle, anchor: index } = e.target.dataset;
    const xy = coord(e);
    checkpoint();
    if (index !== undefined) pi = +index;
    else if (!handle) {
      pi = c().points.length;
      c().points.push(xy);
    }
    drag = {
      id: e.pointerId,
      orig: point().slice(),
      xy,
      handle: handle ? +handle : index === undefined ? 4 : 0,
      mirror: !handle && !index,
    };
    canvas.setPointerCapture(e.pointerId);
    draw();
  };
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const xy = coord(e),
      q = anchor(drag.orig),
      k = drag.handle;
    if (!k)
      c().points[pi] = moveAnchor(q, [
        q[0] + xy[0] - drag.xy[0],
        q[1] + xy[1] - drag.xy[1],
      ]);
    else {
      q[k] = xy[0];
      q[k + 1] = xy[1];
      if (drag.mirror || e.shiftKey) {
        q[6 - k] = 2 * q[0] - q[k];
        q[7 - k] = 2 * q[1] - q[k + 1];
      }
      c().points[pi] = q;
    }
    draw();
  };
  canvas.onlostpointercapture =
    canvas.onpointerup =
    canvas.onpointercancel =
      () => {
        drag = null;
      };
  $("contour").onchange = (e) => {
    ci = +e.target.value;
    pi = 0;
    draw();
  };
  const action = (id, fn) =>
    ($(id).onclick = () => {
      checkpoint();
      fn();
      draw();
    });
  action("clearContour", () => {
    c().points = [];
    pi = 0;
  });
  action("newContour", () => {
    ci = draft.contours.length;
    pi = 0;
    draft.contours.push({ closed: false, points: [] });
  });
  action("dropContour", () => {
    draft.contours.splice(ci, 1);
    ci = pi = 0;
  });
  action("removePoint", () => {
    c().points.splice(pi, 1);
    pi = Math.max(0, pi - 1);
  });
  action("splitPoint", () => {
    splitSegment(c(), pi);
    pi++;
  });
  action("cornerPoint", () => (c().points[pi] = point().slice(0, 2)));
  action("smoothPoint", () => {
    const p = c().points,
      n = p.length,
      q = point();
    const a = p[pi - 1] ?? (c().closed ? p[n - 1] : q),
      b = p[pi + 1] ?? (c().closed ? p[0] : q);
    const dx = (b[0] - a[0]) / 6,
      dy = (b[1] - a[1]) / 6;
    c().points[pi] = [q[0], q[1], q[0] - dx, q[1] - dy, q[0] + dx, q[1] + dy];
  });
  for (const [i, id] of ["anchorX", "anchorY"].entries())
    $(id).onchange = (e) => {
      checkpoint();
      const xy = point().slice(0, 2);
      xy[i] = Math.max(0, Math.min(+e.target.value * 10, 1000));
      c().points[pi] = moveAnchor(point(), xy);
      draw();
    };
  for (const [id, key] of Object.entries({
    pathClosed: "closed",
    pathFilled: "filled",
    pathInk: "color",
    pathFill: "fill",
    pathWidth: "strokeWidth",
  }))
    $(id).onchange = (e) => {
      checkpoint();
      const input = e.target;
      (key === "closed" ? c() : draft)[key] =
        input.type === "checkbox"
          ? input.checked
          : input.type === "number"
            ? Math.max(0, Math.min(160, +input.value))
            : input.value;
      draw();
    };
  $("pathUndo").onclick = () => restore(undo, redo);
  $("pathRedo").onclick = () => restore(redo, undo);
  dialog.onkeydown = (e) => {
    e.stopPropagation();
    if (e.target.matches("input,select")) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      $(e.shiftKey ? "pathRedo" : "pathUndo").click();
    }
    if (e.key === "Delete") $("removePoint").click();
  };
  $("pathCancel").onclick = () => dialog.close();
  $("pathApply").onclick = () => {
    try {
      validateVector({ ...source, ...draft });
      onCommit(draft);
      dialog.close();
    } catch (e) {
      $("pathMessage").textContent = e.message;
    }
  };
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
  draw();
}
