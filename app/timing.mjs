import { initialPose, ancestorLocked, checkMotion } from "./motion.mjs";
const round = (n) => Math.round(n * 1e6) / 1e6;
const key = (time, values = {}, ease = "smooth", curve) => ({
  time,
  ...initialPose,
  ...values,
  ease,
  ...(curve ? { curve } : {}),
});
const rest = key(1),
  hidden = { opacity: 0 },
  spring = [0.23, 1.52, 0.38, 1],
  land = key(1, {}, "ease-out");
export const presets = [
  ["Rise", "Enter", [key(0, { dy: 70, ...hidden }), land]],
  ["Glide in", "Enter", [key(0, { dx: -130, ...hidden }), land]],
  [
    "Pop",
    "Enter",
    [
      key(0, { scale: 0.4, ...hidden }),
      key(0.32, { scale: 0.84 }),
      key(1, {}, "bezier", spring),
    ],
  ],
  ["Focus", "Enter", [key(0, { scale: 1.27, ...hidden }), land]],
  ["Fade in", "Enter", [key(0, hidden), rest]],
  ["Draw line", "Enter", [key(0, { reveal: 0 }), land], "path"],
  ["Pulse", "Accent", [key(0), key(0.37, { scale: 1.15 }), rest]],
  [
    "Nod",
    "Accent",
    [key(0), key(0.26, { angle: -9 }), key(0.6, { angle: 6 }), rest],
  ],
  [
    "Bounce",
    "Accent",
    [
      key(0),
      key(0.38, { dy: -54 }, "ease-out"),
      key(0.68, {}, "ease-in"),
      key(0.83, { dy: -13 }),
      rest,
    ],
  ],
  ["Fade out", "Exit", [key(0), key(1, hidden)]],
  ["Lift away", "Exit", [key(0), key(1, { dy: -74, ...hidden }, "ease-in")]],
  ["Slide out", "Exit", [key(0), key(1, { dx: 150, ...hidden }, "ease-in")]],
  [
    "Fade through",
    "Sequence",
    [key(0, hidden), key(0.22), key(0.76), key(1, hidden)],
  ],
  [
    "Title pass",
    "Sequence",
    [
      key(0, { dx: -96, ...hidden }),
      key(0.25, {}, "ease-out"),
      key(0.75, { dx: 12 }, "linear"),
      key(1, { dx: 106, ...hidden }, "ease-in"),
    ],
  ],
  ["Slow push", "Sequence", [key(0, { scale: 0.9 }), key(1, { scale: 1.1 })]],
].map(([name, category, keys, only]) => ({ name, category, keys, only }));
export function saveMotion(layer, name) {
  const keys = layer?.keys || [];
  if (keys.length < 2) throw Error("Select a layer with at least two keys.");
  const span = keys.at(-1).time - keys[0].time;
  if (!name.trim()) throw Error("Name this motion first.");
  return {
    name: name.trim().slice(0, 48),
    category: "Saved",
    only: keys.some((k) => k.reveal != null && k.reveal !== 1)
      ? "path"
      : undefined,
    keys: keys.map((k) => ({
      ...structuredClone(k),
      time: (k.time - keys[0].time) / span,
    })),
  };
}
export function placePreset(scene, ids, preset, at, duration, stagger = 0) {
  if (!ids.length || !preset)
    throw Error("Choose a motion and at least one layer.");
  if (
    ![at, duration, stagger].every(Number.isFinite) ||
    at < 0 ||
    duration < 0.04 ||
    stagger < 0
  )
    throw Error("Check start, duration and stagger.");
  const s = structuredClone(scene);
  let replaced = 0,
    entrances = 0;
  for (const [i, id] of ids.entries()) {
    const a = s.objects.find((o) => o.id === id);
    if (!a || ancestorLocked(s, a))
      throw Error("Deselect locked layers before applying.");
    if (preset.only && preset.only !== a.type)
      throw Error("This motion needs a path layer.");
    const start = round(at + i * stagger),
      end = round(start + duration);
    if (start < (a.in ?? 0) - 1e-7 || end > (a.out ?? s.duration) + 1e-7)
      throw Error(
        "Motion exceeds the visible range of " +
          (a.text || a.id) +
          ". Adjust start, duration or stagger.",
      );
    const keep = (a.keys || []).filter(
      (k) => k.time < start - 1e-7 || k.time > end + 1e-7,
    );
    replaced += (a.keys?.length || 0) - keep.length;
    const added = preset.keys.map((k) => ({
      ...structuredClone(k),
      time: Math.min(s.duration, round(start + k.time * duration)),
    }));
    // Hold an entrance's first pose up to its scheduled start.
    if (start > 0 && !keep.some((k) => k.time < start)) added[0].ease = "hold";
    if (preset.category === "Enter" || preset.category === "Sequence") {
      if (a.motion !== "none") entrances++;
      a.motion = "none";
      a.at = start;
      if (!keep.some((k) => k.time < start)) a.in = start;
    }
    a.keys = [...keep, ...added].sort((a, b) => a.time - b.time);
  }
  checkMotion(s);
  return { scene: s, replaced, entrances };
}
export function anchors(scene, except, playhead) {
  const times = new Set([
    0,
    scene.duration,
    playhead,
    ...(scene.camera || []).map((c) => c.at),
  ]);
  for (const a of scene.objects)
    if (!except.includes(a.id)) {
      times.add(a.at);
      times.add(a.in);
      times.add(a.out);
      for (const k of a.keys || []) times.add(k.time);
    }
  return [...times].filter(Number.isFinite);
}
export function snapTime(t, targets, pxPerSecond, fps) {
  let distance = 7 / pxPerSecond,
    result = Math.round(t * fps) / fps;
  for (const point of targets)
    if (Math.abs(t - point) <= distance) {
      distance = Math.abs(t - point);
      result = point;
    }
  return result;
}
export const clipStart = (a) => a.in ?? (a.motion === "none" ? 0 : a.at);
export function shiftClips(scene, ids, delta) {
  const layers = scene.objects.filter((a) => ids.includes(a.id));
  if (!layers.length || layers.some((a) => ancestorLocked(scene, a)))
    throw Error("Deselect locked layers to retime this selection.");
  let min = -Infinity,
    max = Infinity;
  for (const a of layers) {
    const times = [clipStart(a), ...(a.keys || []).map((k) => k.time)];
    if (a.motion !== "none") times.push(a.at);
    if (a.out != null) times.push(a.out);
    min = Math.max(min, -Math.min(...times));
    max = Math.min(
      max,
      scene.duration - Math.max(...times),
      scene.duration - 0.001 - clipStart(a),
    );
  }
  const d = Math.max(min, Math.min(max, round(delta)));
  const shift = (t) => Math.max(0, Math.min(scene.duration, t + d));
  return {
    delta: d,
    layers: layers.map((a) => {
      const out = { ...a };
      if (Math.abs(d) < 1e-10) return out;
      if (a.in != null || a.motion === "none") out.in = shift(clipStart(a));
      if (a.out != null) out.out = shift(a.out);
      out.at = shift(a.at);
      if (a.keys) out.keys = a.keys.map((k) => ({ ...k, time: shift(k.time) }));
      return out;
    }),
  };
}
export function peaks(data, rate, start, duration, bins) {
  const result = new Float32Array(bins);
  for (let i = 0; i < bins; i++) {
    const from = Math.floor((start + (i * duration) / bins) * rate);
    const end = Math.min(
      data.length,
      Math.floor((start + ((i + 1) * duration) / bins) * rate),
    );
    for (let j = from; j < end; j++)
      result[i] = Math.max(result[i], Math.abs(data[j]));
  }
  return result;
}
