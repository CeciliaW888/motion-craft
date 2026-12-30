// Coordinates are in thousandths of the layer box. Handles are absolute.
// An anchor is [x,y] or [x,y,inX,inY,outX,outY].
export function validateVector(a) {
  if (a.type !== "path") {
    if (a.contours != null || a.strokeWidth != null || a.filled != null)
      throw Error("Path properties need a path layer");
    return;
  }
  const invalid = () => {
    throw Error("Invalid vector geometry on " + a.id);
  };
  if (
    !Number.isFinite(a.strokeWidth) ||
    a.strokeWidth < 0 ||
    a.strokeWidth > 160 ||
    typeof a.filled !== "boolean" ||
    (!a.filled && !a.strokeWidth)
  )
    invalid();
  if (
    !Array.isArray(a.contours) ||
    !a.contours.length ||
    a.contours.length > 32
  )
    invalid();
  let count = 0;
  for (const c of a.contours) {
    if (
      !c ||
      typeof c.closed !== "boolean" ||
      !Array.isArray(c.points) ||
      c.points.length < 2
    )
      invalid();
    if ((count += c.points.length) > 512) invalid();
    for (const q of c.points) {
      if (
        !Array.isArray(q) ||
        ![2, 6].includes(q.length) ||
        q.some((n) => !Number.isFinite(n) || n < -4000 || n > 5000)
      )
        invalid();
    }
  }
}
export const anchor = (q) => (q.length === 2 ? [...q, ...q, ...q] : q.slice());
export function pathData(contours, w = 1000, h = 1000) {
  const xy = (a, i = 0) =>
    [+((a[i] * w) / 1000).toFixed(4), +((a[i + 1] * h) / 1000).toFixed(4)].join(
      " ",
    );
  return contours
    .map((c) => {
      const p = c.points;
      if (!p.length) return "";
      let d = "M" + xy(p[0]);
      for (let i = 1; i < p.length + Number(c.closed); i++) {
        const a = anchor(p[i - 1]),
          b = anchor(p[i % p.length]);
        if (a[4] === a[0] && a[5] === a[1] && b[2] === b[0] && b[3] === b[1])
          d += " L" + xy(b);
        else d += " C" + xy(a, 4) + " " + xy(b, 2) + " " + xy(b);
      }
      return d + (c.closed ? " Z" : "");
    })
    .join(" ");
}
export function splitSegment(c, i) {
  const p = c.points,
    j = (i + 1) % p.length;
  if (!c.closed && j === 0) return;
  const a = anchor(p[i]),
    b = anchor(p[j]);
  const mid = (x, y) => [(x[0] + y[0]) / 2, (x[1] + y[1]) / 2];
  const ab = mid(a, a.slice(4)),
    bc = mid(a.slice(4), b.slice(2)),
    cd = mid(b.slice(2), b);
  const u = mid(ab, bc),
    v = mid(bc, cd);
  a.splice(4, 2, ...ab);
  b.splice(2, 2, ...cd);
  p[i] = a;
  p[j] = b;
  p.splice(i + 1, 0, [...mid(u, v), ...u, ...v]);
}
export function vectorMarkup(a) {
  return (
    '<svg width="100%" height="100%" viewBox="0 0 ' +
    a.w +
    " " +
    a.h +
    '" preserveAspectRatio="none" style="display:block;overflow:visible"><path data-ink="" pathLength="1" d="' +
    pathData(a.contours, a.w, a.h) +
    '" fill-rule="evenodd" fill="' +
    (a.filled ? a.fill : "none") +
    '" stroke="' +
    a.color +
    '" stroke-width="' +
    a.strokeWidth +
    '" stroke-linejoin="round" stroke-linecap="round"/></svg>'
  );
}
