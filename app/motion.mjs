export const sizes = {
  "16:9": [1600, 900],
  "9:16": [900, 1600],
  "1:1": [1200, 1200],
};
export const dimensions = (p) => sizes[p.ratio] || sizes["16:9"];
export const easings = ["linear", "smooth", "ease-in", "ease-out", "hold"];
export const axes = {
  dx: [-4800, 4800, 0],
  dy: [-4800, 4800, 0],
  scale: [0.001, 20, 1],
  angle: [-3600, 3600, 0],
  opacity: [0, 1, 1],
};
export const initialPose = Object.fromEntries(
  Object.entries(axes).map(([k, v]) => [k, v[2]]),
);
export function pose(a, t) {
  let prev = { ...initialPose, time: 0 };
  for (const k of a.keys || []) {
    if (k.time <= t) {
      prev = k;
      continue;
    }
    let u = Math.max(0, (t - prev.time) / (k.time - prev.time));
    if (k.ease === "hold") u = 0;
    if (k.ease === "smooth") u = u * u * (3 - 2 * u);
    if (k.ease === "ease-in") u = u * u * u;
    if (k.ease === "ease-out") u = 1 - (1 - u) ** 3;
    return Object.fromEntries(
      Object.keys(initialPose).map((x) => [x, prev[x] + (k[x] - prev[x]) * u]),
    );
  }
  return Object.fromEntries(Object.keys(initialPose).map((x) => [x, prev[x]]));
}
export function animate(el, a, t) {
  const v = pose(a, t);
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
      for (const [field, [lo, hi]] of Object.entries(axes))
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
