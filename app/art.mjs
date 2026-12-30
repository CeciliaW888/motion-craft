import { looks, feedbackFor, planDirection } from "./direction.mjs";
import { sampleFrames } from "./browser-export.mjs";
import { stable } from "./scene.mjs";

async function reference(file) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12000000
  )
    throw Error("Use PNG, JPEG or WebP up to 12 MB.");
  const img = await createImageBitmap(file);
  try {
    const s = Math.min(1, 1200 / Math.max(img.width, img.height)),
      canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * s));
    canvas.height = Math.max(1, Math.round(img.height * s));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return {
      kind: "reference",
      data: canvas.toDataURL("image/jpeg", 0.9).split(",")[1],
    };
  } finally {
    img.close();
  }
}

export function setupArt(getContext) {
  const $ = (id) => document.getElementById(id),
    dialog = $("artDialog");
  let refs = [],
    frames = [],
    revision = null,
    frameKey = "",
    generation = 0;
  const key = (c) => stable([c.project.id, c.project.revision, c.scope]);
  const setBusy = (b) => {
    for (const id of [
      "artFiles",
      "grabFrame",
      "grabSequence",
      "artDone",
      "artClear",
    ])
      $(id).disabled = b;
    dialog.setAttribute("aria-busy", String(b));
  };
  function render() {
    const preset = $("look").value,
      [name, hint, colors] = looks[preset];
    $("lookNote").textContent = hint;
    $("swatches").replaceChildren(
      ...colors.map((color) => {
        const chip = document.createElement("i");
        chip.style.background = color;
        chip.title = color;
        return chip;
      }),
    );
    $("passNote").hidden = !revision;
    $("passNote").textContent = revision?.feedback || "";
    $("artOpen").textContent =
      (revision ? "Refine" : preset === "adaptive" ? "Art direction" : name) +
      "   ·   " +
      (refs.length + frames.length) +
      (refs.length + frames.length === 1 ? " image" : " images");
    for (const [id, items] of [
      ["artRefs", refs],
      ["artFrames", frames],
    ]) {
      const el = $(id);
      el.replaceChildren();
      items.forEach((item, i) => {
        const tile = document.createElement("button"),
          img = new Image();
        img.src = "data:image/jpeg;base64," + item.data;
        const caption =
          item.kind === "reference"
            ? "Reference " + (i + 1)
            : (item.kind === "proposal" ? "Draft " : "") +
              item.time.toFixed(2) +
              "s";
        img.alt = caption;
        tile.title = "Remove " + caption;
        tile.append(img, caption + " ×");
        tile.onclick = () => {
          items.splice(i, 1);
          render();
        };
        el.append(tile);
      });
    }
  }
  function reset() {
    generation++;
    refs = [];
    frames = [];
    frameKey = "";
    revision = null;
    $("directionNote").value = "";
    $("look").value = "adaptive";
    $("artStatus").textContent = "";
    $("artFiles").value = "";
    setBusy(false);
    render();
  }
  async function work(action) {
    const id = ++generation;
    setBusy(true);
    $("artStatus").textContent = "Preparing images…";
    try {
      const apply = await action();
      if (id === generation) {
        apply();
        $("artStatus").textContent = "Ready. Click a thumbnail to remove it.";
        render();
      }
    } catch (e) {
      if (id === generation) $("artStatus").textContent = e.message;
    } finally {
      if (id === generation) setBusy(false);
    }
  }
  function payload() {
    const c = getContext();
    if ((frames.length || revision) && (key(c) !== frameKey || c.dirty))
      throw Error(
        "Scope or project changed. Clear or refresh the direction frames.",
      );
    const data = {
      preset: $("look").value,
      note: $("directionNote").value.trim(),
      images: [...refs, ...frames],
      feedback: revision?.feedback || "",
      changes: revision?.changes || [],
    };
    planDirection(data);
    return data;
  }
  function open() {
    const c = getContext();
    $("artStatus").textContent =
      (frames.length || revision) && (key(c) !== frameKey || c.dirty)
        ? "This draft is stale. Clear it and capture again."
        : "";
    $("artScope").textContent = $("scopeDisplay").textContent;
    render();
    dialog.showModal();
  }
  function capture(sequence) {
    const c = getContext();
    if (c.dirty) {
      $("artStatus").textContent = "Save the project before capturing frames.";
      return;
    }
    if (revision && frameKey !== key(c)) {
      $("artStatus").textContent =
        "Start a new pass or restore the original scope.";
      return;
    }
    const p = revision?.project || c.project;
    const scene = p.scenes.find((s) => s.id === c.sceneId) || p.scenes[0];
    const start = p.scenes
      .slice(0, p.scenes.indexOf(scene))
      .reduce((t, s) => t + s.duration, 0);
    const times = sequence
      ? [0.12, 0.53, 0.94].map((f) => start + scene.duration * f)
      : [Math.max(start, Math.min(start + scene.duration - 0.001, c.time))];
    work(async () => {
      const shots = await sampleFrames(
        p,
        times,
        revision?.changes.length ? "proposal" : "frame",
      );
      return () => {
        frames = shots;
        frameKey = key(c);
      };
    });
  }
  $("addReference").onclick = () => $("artFiles").click();
  $("artFiles").onchange = (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (files.length + refs.length > 3) {
      $("artStatus").textContent = "Choose up to three references.";
      return;
    }
    work(async () => {
      const added = await Promise.all(files.map(reference));
      return () => refs.push(...added);
    });
  };
  $("look").replaceChildren(
    ...Object.entries(looks).map(([id, [name]]) => new Option(name, id)),
  );
  $("look").onchange = render;
  $("grabFrame").onclick = () => capture(false);
  $("grabSequence").onclick = () => capture(true);
  $("artDone").onclick = () => dialog.close();
  $("artClear").onclick = reset;
  dialog.oncancel = (e) => {
    if (dialog.getAttribute("aria-busy") === "true") e.preventDefault();
  };
  reset();
  return {
    reset,
    open,
    payload,
    clearDraft() {
      revision = null;
      frames = [];
      frameKey = "";
      render();
    },
    refine({ project, report, time, ratings, notes }) {
      const c = getContext();
      if (
        c.dirty ||
        report.revision !== c.project.revision ||
        (report.scope && stable(report.scope) !== stable(c.scope))
      )
        throw Error(
          "Restore the original editing scope and save before refining.",
        );
      const feedback = feedbackFor(report, c.scope, notes, ratings, time);
      revision = { feedback, changes: report.changes || [], project };
      frames = [];
      frameKey = key(c);
      if (report.request) $("request").value = report.request;
      else if (!$("request").value.trim())
        $("request").value = "Improve this composition using the review notes.";
      open();
      const s =
        c.scope.sceneId && project.scenes.find((s) => s.id === c.scope.sceneId);
      const start = s
        ? project.scenes
            .slice(0, project.scenes.indexOf(s))
            .reduce((n, a) => n + a.duration, 0)
        : 0;
      const at = s
        ? Math.max(start, Math.min(time, start + s.duration - 0.001))
        : time;
      work(async () => {
        const shots = await sampleFrames(
          project,
          [at],
          report.changes ? "proposal" : "frame",
        );
        return () => {
          frames = shots;
        };
      });
    },
  };
}
