export const sizes = {
  "16:9": [1600, 900],
  "9:16": [900, 1600],
  "1:1": [1200, 1200],
};
export const dimensions = (p) => sizes[p.ratio] || sizes["16:9"];
export const easings = [
  "linear",
  "smooth",
  "ease-in",
  "ease-out",
  "hold",
  "bezier",
];
export const axes = {
  dx: [-4800, 4800, 0],
  dy: [-4800, 4800, 0],
  scale: [0.001, 20, 1],
  angle: [-3600, 3600, 0],
  opacity: [0, 1, 1],
  reveal: [0, 1, 1],
};
export const initialPose = Object.fromEntries(
  Object.entries(axes).map(([k, v]) => [k, v[2]]),
);
export function validCurve(c) {
  return (
    Array.isArray(c) &&
    c.length === 4 &&
    c.every(
      (v, i) =>
        Number.isFinite(v) && (i % 2 ? v >= -2 && v <= 3 : v >= 0 && v <= 1),
    )
  );
}
// The x coordinates encode elapsed time, so invert x before evaluating y.
export function progress(t, ease, curve) {
  if (t <= 0 || t >= 1) return Math.max(0, Math.min(t, 1));
  if (ease === "hold") return 0;
  if (ease === "smooth") return t * t * (3 - 2 * t);
  if (ease === "ease-in") return t ** 3;
  if (ease === "ease-out") return 1 - (1 - t) ** 3;
  if (ease !== "bezier") return t;
  const [x1, y1, x2, y2] = curve;
  const cubic = (u, a, b) =>
    3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u * u * b + u ** 3;
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 24; i++) {
    const u = (lo + hi) / 2;
    if (cubic(u, x1, x2) < t) lo = u;
    else hi = u;
  }
  return cubic((lo + hi) / 2, y1, y2);
}
export function pose(a, t) {
  let prev = { ...initialPose, time: 0 };
  for (const k of a.keys || []) {
    if (k.time <= t) {
      prev = k;
      continue;
    }
    const q = (t - prev.time) / (k.time - prev.time);
    const common = progress(q, k.ease, k.curve);
    return Object.fromEntries(
      Object.keys(initialPose).map((x) => {
        const u = k.curves?.[x] ? progress(q, "bezier", k.curves[x]) : common;
        const start = prev[x] ?? initialPose[x];
        const v = start + ((k[x] ?? initialPose[x]) - start) * u;
        return [x, Math.min(axes[x][1], Math.max(axes[x][0], v))];
      }),
    );
  }
  return Object.fromEntries(
    Object.keys(initialPose).map((x) => [x, prev[x] ?? initialPose[x]]),
  );
}
export function animate(el, a, t) {
  const v = pose(a, t);
  if (a.type === "path") {
    const ink = el.querySelector("[data-ink]");
    ink.style.strokeDasharray = v.reveal === 1 ? "none" : "1 1";
    ink.style.strokeDashoffset = 1 - v.reveal;
    ink.style.strokeOpacity = v.reveal === 0 ? 0 : 1;
  }
  el.style.transform =
    "translate(" +
    v.dx +
    "px," +
    v.dy +
    "px) rotate(" +
    v.angle +
    "deg) scale(" +
    v.scale +
    ")";
  el.style.opacity =
    t < (a.in ?? 0) || t >= (a.out ?? Infinity) ? 0 : v.opacity;
}
export function checkMotion(s) {
  const objects = new Map(s.objects.map((a) => [a.id, a]));
  for (const a of s.objects) {
    const fail = () => {
      throw Error("Invalid motion or hierarchy for " + a.id);
    };
    const active = new Set([a.id]);
    let n = a;
    while (n.parent) {
      n = objects.get(n.parent);
      if (!n || n.type !== "group" || active.has(n.id) || active.size > 12)
        fail();
      active.add(n.id);
    }
    if (a.component !== undefined && !/^[\w-]{1,64}$/.test(a.component)) fail();
    if (
      a.in !== undefined &&
      (!Number.isFinite(a.in) || a.in < 0 || a.in >= s.duration)
    )
      fail();
    if (
      a.out !== undefined &&
      (!Number.isFinite(a.out) || a.out <= (a.in ?? 0) || a.out > s.duration)
    )
      fail();
    if (
      a.weight !== undefined &&
      ![400, 500, 600, 700, 800, 900].includes(a.weight)
    )
      fail();
    if (a.align !== undefined && !["left", "center", "right"].includes(a.align))
      fail();
    if (a.clip !== undefined && typeof a.clip !== "boolean") fail();
    if (a.keys !== undefined && (!Array.isArray(a.keys) || a.keys.length > 500))
      fail();
    let prev = -1;
    for (const k of a.keys || []) {
      if (
        !Number.isFinite(k.time) ||
        k.time < 0 ||
        k.time > s.duration ||
        k.time <= prev ||
        !easings.includes(k.ease)
      )
        fail();
      if (
        (k.ease === "bezier" || k.curve !== undefined) &&
        !validCurve(k.curve)
      )
        fail();
      if (
        k.curves !== undefined &&
        (!k.curves ||
          typeof k.curves !== "object" ||
          Array.isArray(k.curves) ||
          Object.entries(k.curves).some(
            ([name, c]) => !Object.hasOwn(axes, name) || !validCurve(c),
          ))
      )
        fail();
      for (const [field, [lo, hi]] of Object.entries(axes))
        if (field !== "reveal" || k.reveal !== undefined)
          if (!Number.isFinite(k[field]) || k[field] < lo || k[field] > hi)
            fail();
      prev = k.time;
    }
  }
}
export function retime(s, duration) {
  const ratio = duration / s.duration;
  for (const a of s.objects) {
    a.at *= ratio;
    if (a.in != null) a.in *= ratio;
    if (a.out != null) a.out = Math.min(duration, a.out * ratio);
    for (const k of a.keys || []) k.time = Math.min(duration, k.time * ratio);
  }
  for (const c of s.camera || []) c.at = Math.min(duration, c.at * ratio);
  s.duration = duration;
}
export function ancestorLocked(s, a) {
  const visited = new Set();
  for (let n = a; n; n = s.objects.find((o) => o.id === n.parent)) {
    if (visited.has(n)) throw Error("Circular parent");
    visited.add(n);
    if (n.locked) return true;
  }
  return false;
}
export function migrate(p) {
  const copy = structuredClone(p);
  if (copy.version != null && ![1, 2].includes(copy.version))
    throw Error("Unsupported project version");
  copy.version = 2;
  copy.ratio ??= "16:9";
  return copy;
}
