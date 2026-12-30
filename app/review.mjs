import { compile, esc } from "./scene.mjs";
import { dimensions } from "./motion.mjs";

export function sampleTimes(project) {
  let start = 0;
  const result = [];
  for (const s of project.scenes) {
    const ts = new Set([
      s.duration * 0.25,
      s.duration * 0.55,
      s.duration * 0.88,
      Math.max(0, s.duration - 0.06),
    ]);
    const beats = s.objects
      .flatMap((a) => [a.at, ...(a.keys || []).map((k) => k.time)])
      .filter((t) => t > 0.02 && t < s.duration);
    for (const t of [...new Set(beats)].sort((a, b) => a - b).slice(0, 6))
      ts.add(t);
    for (const t of [...ts].sort((a, b) => a - b))
      result.push({ scene: s, time: +(start + t).toFixed(4) });
    start += s.duration;
  }
  return result;
}
export function compareFlags(before, after) {
  const sig = (f) => JSON.stringify([f.sceneId, f.id, f.reason]);
  const old = new Set(before.map(sig)),
    updated = new Set(after.map(sig));
  return {
    added: after.filter((f) => !old.has(sig(f))),
    resolved: before.filter((f) => !updated.has(sig(f))),
    retained: after.filter((f) => old.has(sig(f))),
  };
}
function examine(win, s, time, flags) {
  const world = win.document.getElementById("world-" + s.id);
  const visible = (el) => {
    for (let node = el; node && node !== world; node = node.parentElement)
      if (node.style.opacity !== "" && +node.style.opacity < 0.5) return false;
    return true;
  };
  let present = false;
  const flag = (id, reason) => {
    const key = JSON.stringify([s.id, id, reason]);
    if (!flags.has(key))
      flags.set(key, { id, reason, sceneId: s.id, scene: s.title, time });
  };
  for (const layer of world.querySelectorAll("[data-object]")) {
    const id = layer.dataset.object;
    if (layer.classList.contains("group") || !visible(layer)) continue;
    const img = layer.querySelector("img");
    if (img && !img.naturalWidth) flag(id, "Image missing");
    const box = layer.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) continue;
    if (
      box.right <= 0 ||
      box.bottom <= 0 ||
      box.x >= win.innerWidth ||
      box.y >= win.innerHeight
    ) {
      flag(id, "Outside frame");
      continue;
    }
    if (
      layer.querySelector("[data-ink]")?.style.strokeOpacity === "0" &&
      layer.querySelector("[data-ink]").getAttribute("fill") === "none"
    )
      continue;
    present = true;
    for (const span of layer.querySelectorAll("span")) {
      if (!span.textContent.trim()) continue;
      const text = span.getBoundingClientRect();
      if (
        text.left < -1 ||
        text.top < -1 ||
        text.right > win.innerWidth + 1 ||
        text.bottom > win.innerHeight + 1
      )
        flag(id, "Text crosses frame");
      if (
        layer.scrollHeight > layer.clientHeight + 2 ||
        layer.scrollWidth > layer.clientWidth + 2
      )
        flag(id, "Text overflows layer");
      if (
        (parseFloat(win.getComputedStyle(span).fontSize) * box.height) /
          layer.offsetHeight /
          Math.min(win.innerWidth, win.innerHeight) <
        0.02
      )
        flag(id, "Small text");
    }
  }
  if (!present) flag("scene", "Possibly empty frame");
}
export async function audit(frame, project, active) {
  const win = frame.contentWindow,
    doc = win.document;
  if (!win.renderAt) throw Error("Preview unavailable");
  await doc.fonts.ready;
  await Promise.all([...doc.images].map((i) => i.decode().catch(() => {})));
  const flags = new Map(),
    samples = sampleTimes(project);
  for (const [i, sample] of samples.entries()) {
    if (!active()) return;
    if (i % 16 === 15) await new Promise(requestAnimationFrame);
    if (!active()) return;
    win.renderAt(sample.time);
    examine(win, sample.scene, sample.time, flags);
  }
  return { frames: samples.length, flags: [...flags.values()] };
}
export function reviewStart(after, edits, fallback) {
  const op = edits?.[0];
  if (!op) return fallback;
  let start = 0;
  for (const scene of after.scenes) {
    if (scene.id === op.sceneId) {
      const layer = scene.objects.find((a) => a.id === op.objectId);
      const end = layer?.out ?? scene.duration;
      const begin = Math.max(layer?.at || 0, layer?.in || 0);
      return (
        start +
        Math.min(end - 0.001, begin + Math.max(0.35, (end - begin) * 0.5))
      );
    }
    start += scene.duration;
  }
  return fallback;
}
const criteria = [
  ["intent", "Does the result communicate the brief?"],
  ["hierarchy", "Is the subject easy to follow?"],
  ["timing", "Do the movements and holds feel purposeful?"],
  ["continuity", "Do the scenes and style belong together?"],
];
export function openReview(before, after, proposal, at, refine) {
  const $ = (id) => document.getElementById(id),
    dialog = $("comparison"),
    area = $("versions"),
    scrub = $("compareTime");
  const projects = proposal ? [before, after] : [after];
  const [w, h] = dimensions(after);
  const report = {
    title: after.title,
    revision: after.revision,
    request: proposal?.request,
    summary: proposal?.summary,
    scope: proposal?.scope,
    changes: proposal?.changes,
  };
  const controls = $("reviewTools");
  let raf = 0,
    alive = true;
  area.replaceChildren();
  scrub.max = Math.max(
    ...projects.map((p) => p.scenes.reduce((n, s) => n + s.duration, 0)),
  );
  scrub.value = reviewStart(after, proposal?.changes, at);
  area.style.opacity = 0;
  $("compareTitle").textContent = proposal
    ? "Before and after"
    : "Composition review";
  controls.innerHTML =
    '<div class="review-controls"><button id="reviewPlay">Play</button><output id="reviewClock"></output><span id="reviewCount">Checking frames…</span><button id="downloadReview" disabled>Save review</button><button id="refineReview" class="primary" disabled>Prepare next pass</button></div>' +
    (proposal
      ? '<p class="review-note">' +
        esc(proposal.request || proposal.summary) +
        "</p>"
      : "") +
    '<div id="reviewFlags"></div><details><summary>Creative review</summary><div class="rubric">' +
    criteria
      .map(
        ([id, label]) =>
          "<label>" +
          label +
          '<select data-score="' +
          id +
          '"><option value="">Unrated</option><option>Needs work</option><option>Works</option><option>Strong</option></select></label>',
      )
      .join("") +
    '</div><textarea id="reviewNotes" placeholder="What should change in the next pass?"></textarea></details>';
  dialog.showModal();
  const frames = projects.map((project, i) => {
    const frame = document.createElement("iframe");
    frame.title = proposal ? (i ? "After" : "Before") : "Composition";
    frame.style.aspectRatio = w + "/" + h;
    frame.style.width =
      "min(" + (proposal ? "48%" : "90%") + ", " + (42 * w) / h + "vh)";
    frame.style.height = "auto";
    const ready = new Promise((resolve) => (frame.onload = resolve));
    frame.srcdoc = compile(project, "/render/" + project.id + "/");
    area.append(frame);
    return { frame, ready, project };
  });
  const paint = () => {
    for (const { frame } of frames)
      frame.contentWindow?.renderAt?.(+scrub.value);
    $("reviewClock").textContent =
      Number(scrub.value).toFixed(2) +
      " / " +
      Number(scrub.max).toFixed(2) +
      "s";
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    $("reviewPlay").textContent = "Play";
  };
  $("reviewPlay").onclick = () => {
    if (raf) {
      stop();
      return;
    }
    if (+scrub.value >= +scrub.max - 0.01) scrub.value = 0;
    const start = performance.now() - scrub.value * 1000;
    $("reviewPlay").textContent = "Pause";
    const tick = (now) => {
      scrub.value = (now - start) / 1000;
      paint();
      if (+scrub.value >= +scrub.max - 0.01) stop();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };
  scrub.oninput = () => {
    stop();
    paint();
  };
  dialog.onclose = () => {
    alive = false;
    stop();
    area.replaceChildren();
  };
  $("doneCompare").onclick = () => dialog.close();
  const getRatings = () =>
    Object.fromEntries(
      [...dialog.querySelectorAll("[data-score]")].map((el) => [
        el.dataset.score,
        el.value || null,
      ]),
    );
  $("refineReview").onclick = () => {
    stop();
    const data = {
      project: after,
      report,
      notes: $("reviewNotes").value,
      ratings: getRatings(),
      time: +scrub.value,
    };
    dialog.close();
    refine(data);
  };
  $("downloadReview").onclick = () => {
    const ratings = getRatings();
    const file = new Blob(
      [
        JSON.stringify(
          { ...report, ratings, notes: $("reviewNotes").value },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const link = document.createElement("a");
    link.download = "review-" + after.id + "-r" + after.revision + ".json";
    link.href = URL.createObjectURL(file);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  $("reviewFlags").onclick = (e) => {
    const b = e.target.closest("[data-flag]");
    if (b) {
      stop();
      scrub.value = b.dataset.flag;
      paint();
    }
  };
  Promise.all(
    frames.map(async ({ frame, ready, project }) => {
      await ready;
      if (!alive) return;
      return audit(frame, project, () => alive);
    }),
  )
    .then((results) => {
      if (!alive) return;
      const current = results.at(-1);
      const { added, resolved, retained } = compareFlags(
        proposal ? results[0].flags : [],
        current.flags,
      );
      Object.assign(report, {
        result: current,
        ...(proposal ? { baseline: results[0], added, resolved } : {}),
      });
      $("reviewCount").textContent =
        current.frames +
        " sampled frames · " +
        (proposal
          ? added.length +
            " new · " +
            resolved.length +
            " resolved · " +
            retained.length +
            " existing"
          : added.length + " flags");
      const button = (f, prefix) =>
        '<button data-flag="' +
        f.time +
        '">' +
        prefix +
        f.time.toFixed(2) +
        "s · " +
        esc(f.id) +
        " · " +
        esc(f.reason) +
        "</button>";
      $("reviewFlags").innerHTML =
        added.map((f) => button(f, proposal ? "New · " : "")).join("") +
        retained.map((f) => button(f, "")).join("") +
        resolved.map((f) => button(f, "Resolved · ")).join("") +
        '<p class="review-note">Sampled layout checks can flag intentional exits or crops. Play the sequence to assess timing and intent.</p>';
      area.style.opacity = 1;
      $("downloadReview").disabled = false;
      $("refineReview").disabled = false;
      paint();
    })
    .catch((err) => {
      if (alive) {
        area.style.opacity = 1;
        $("reviewCount").textContent = err.message;
        paint();
      }
    });
}
