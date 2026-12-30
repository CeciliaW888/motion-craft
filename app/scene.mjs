import { validateVector, vectorMarkup } from "./vector.mjs";
import {
  axes,
  progress,
  sizes,
  dimensions,
  checkMotion,
  pose,
  animate,
  initialPose,
  migrate,
  ancestorLocked,
} from "./motion.mjs";
export const W = 1600,
  H = 900;
export const types = [
  "text",
  "card",
  "note",
  "arrow",
  "image",
  "circle",
  "shape",
  "path",
  "group",
];
export const motions = ["none", "stack", "grow", "draw", "flip", "drop"];
export const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const idRe = /^[a-zA-Z0-9_-]{1,64}$/;
const safeColor = (s) => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s);
export const stable = (v) =>
  v === null || typeof v !== "object"
    ? JSON.stringify(v)
    : Array.isArray(v)
      ? "[" + v.map(stable).join(",") + "]"
      : "{" +
        Object.keys(v)
          .sort()
          .map((k) => JSON.stringify(k) + ":" + stable(v[k]))
          .join(",") +
        "}";
const finite = (n, min, max) =>
  typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
export function validate(p) {
  if (
    !p ||
    typeof p.id !== "string" ||
    !idRe.test(p.id) ||
    typeof p.title !== "string" ||
    p.title.length > 200 ||
    !Array.isArray(p.scenes) ||
    p.scenes.length < 1 ||
    p.scenes.length > 60
  )
    throw Error("Invalid project");
  for (const s of p.scenes) {
    if (
      !Array.isArray(s.camera ?? []) ||
      ["say", "see", "move", "keep"].some(
        (k) => s[k] != null && typeof s[k] !== "string",
      )
    )
      throw Error("Invalid scene content");
    for (const a of s.objects || [])
      if (
        (a.parent != null && typeof a.parent !== "string") ||
        (a.src != null && typeof a.src !== "string") ||
        (a.sub != null && typeof a.sub !== "string")
      )
        throw Error("Invalid layer properties");
  }
  if (
    !Object.hasOwn(sizes, p.ratio ?? "16:9") ||
    ![1, 2].includes(p.version ?? 1) ||
    !Number.isSafeInteger(p.revision) ||
    p.revision < 0
  )
    throw Error("Invalid version, revision or aspect ratio");
  const seen = new Set();
  for (const s of p.scenes) {
    if (
      typeof s.id !== "string" ||
      !idRe.test(s.id) ||
      seen.has(s.id) ||
      !finite(s.duration, 0.5, 300) ||
      typeof s.title !== "string" ||
      !Array.isArray(s.objects) ||
      s.objects.length > 100
    )
      throw Error("Invalid scene " + s.id);
    seen.add(s.id);
    if (s.background && !safeColor(s.background))
      throw Error("Invalid background");
    checkMotion(s);
    const os = new Set();
    for (const a of s.objects) {
      if (
        typeof a.id !== "string" ||
        !idRe.test(a.id) ||
        os.has(a.id) ||
        !types.includes(a.type) ||
        !motions.includes(a.motion) ||
        !finite(a.x, -W, 2 * W) ||
        !finite(a.y, -H, 2 * H) ||
        !finite(a.w, 10, 2 * W) ||
        !finite(a.h, 10, 2 * H) ||
        !finite(a.at, 0, s.duration) ||
        !finite(a.fontSize, 12, 180) ||
        !finite(a.radius ?? 24, 0, 999) ||
        typeof a.locked !== "boolean" ||
        !safeColor(a.fill) ||
        !safeColor(a.color) ||
        typeof a.text !== "string" ||
        a.text.length > 2000 ||
        String(a.sub ?? "").length > 2000
      )
        throw Error("Invalid object " + a.id + " in " + s.id);
      if (
        a.type === "image" &&
        !/^assets\/[\w .()\-\/]+\.(png|jpg|jpeg|webp|svg)$/i.test(a.src || "")
      )
        throw Error("Invalid image path");
      if (a.src && String(a.src).split("/").includes(".."))
        throw Error("Unsafe asset path");
      validateVector(a);
      os.add(a.id);
    }
    for (const c of s.camera ?? []) {
      if (
        typeof c.id !== "string" ||
        !idRe.test(c.id) ||
        !["wide", "close", "follow"].includes(c.type) ||
        !finite(c.at, 0, s.duration) ||
        !finite(c.fill, 0.15, 1) ||
        (c.type !== "wide" && !os.has(c.target))
      )
        throw Error("Invalid camera cue");
    }
  }
  if (p.voice != null && p.voice !== "" && p.voice !== "voice.wav")
    throw Error("Only local voice.wav is supported");
  return p;
}
export const makeObject = (id, type = "card", opts = {}) => ({
  id,
  type,
  text: type === "arrow" ? "" : "New " + type,
  sub: "",
  x: 180,
  y: 300,
  w: 380,
  h: 145,
  fill: "#e8f3ec",
  color: "#183449",
  fontSize: 48,
  motion: "stack",
  at: 1,
  locked: false,
  radius: 24,
  ...opts,
});
export const makeScene = (id, title = "New scene") => ({
  id,
  title,
  duration: 8,
  say: "",
  see: "",
  move: "",
  keep: "",
  camera: [{ id: id + "-wide", type: "wide", at: 0, fill: 1 }],
  objects: [
    makeObject(id + "-title", "text", {
      text: title,
      x: 90,
      y: 80,
      w: 1420,
      h: 140,
      fontSize: 76,
      motion: "none",
      at: 0,
    }),
  ],
});
export function boardFrom(p) {
  const [W, H] = dimensions(p);
  return {
    motionCraft: migrate(p),
    title: p.title,
    ratio: p.ratio,
    scenes: p.scenes.map((s) => ({
      title: s.title,
      say: s.say,
      text: s.objects
        .filter(
          (a) => !["path", "shape", "group", "image", "arrow"].includes(a.type),
        )
        .map((a) => a.text),
      see: s.see,
      move: s.move,
      keep: s.keep,
      use: s.objects
        .filter((a) => a.type === "image")
        .map((a) => ({
          id: a.src
            .split("/")
            .pop()
            .replace(/\.[^.]+$/, ""),
          x: a.x / W,
          y: a.y / H,
          w: a.w / W,
        })),
    })),
  };
}
export function fromBoard(b, id) {
  if (b?.motionCraft) {
    const p = migrate(b.motionCraft);
    p.id = id;
    p.revision = 0;
    return validate(p);
  }
  if (!b || !Array.isArray(b.scenes) || !b.scenes.length)
    throw Error("board.json must contain scenes");
  return {
    id,
    title: String(b.title || "Imported storyboard"),
    revision: 0,
    ratio: "16:9",
    style: "freeform-canvas",
    description: "Imported Oil Video storyboard",
    director:
      "Use Oil Video design direction and preserve the subject between scenes.",
    scenes: b.scenes.slice(0, 60).map((x, i) => {
      const s = makeScene(
        "scene-" + (i + 1),
        String(x.title || "Scene " + (i + 1)),
      );
      s.say = String(x.say || "");
      s.see = String(x.see || "");
      s.move = String(x.move || "");
      s.keep = String(x.keep || "");
      s.duration = Math.min(60, Math.max(5, s.say.split(/\s+/).length / 2.5));
      const texts = Array.isArray(x.text) ? x.text.slice(0, 6) : [];
      texts.forEach((a, j) =>
        s.objects.push(
          makeObject(s.id + "-obj" + j, "card", {
            text: String(a),
            x: 90 + (j % 3) * 475,
            y: 290 + Math.floor(j / 3) * 230,
            w: 420,
            h: 170,
            at: Math.min(s.duration, j * 0.7 + 1),
            fontSize: 42,
          }),
        ),
      );
      return s;
    }),
  };
}
export const objectCSS = `
.world{position:absolute;left:0;top:0;width:1600px;height:900px;background:#fbfaf7;overflow:hidden;font-family:Inter,"Segoe UI",Arial,sans-serif;color:#182730;isolation:isolate}
.obj{position:absolute;display:flex;flex-direction:column;justify-content:center;box-sizing:border-box;overflow:hidden;line-height:1.12;white-space:pre-wrap;overflow-wrap:anywhere;min-width:0;min-height:0}
.obj.text{font-weight:680;letter-spacing:-.035em;background:transparent!important}
.obj.card{padding:26px 32px;border:2px solid rgba(24,39,48,.12);box-shadow:0 9px 20px rgba(24,39,48,.10);font-weight:700;letter-spacing:-.025em}
.obj.note{padding:22px 30px;border:1px solid rgba(24,39,48,.12);font-weight:650;box-shadow:0 6px 13px rgba(24,39,48,.08)}
.obj.circle{align-items:center;text-align:center;font-weight:650;border:3px solid currentColor}
.obj.path{background:transparent!important;overflow:visible}
.obj.arrow{overflow:visible;background:transparent!important}
.obj.arrow svg{display:block;width:100%;height:100%;overflow:visible}
.obj.image img{width:100%;height:100%;object-fit:contain}
.obj .sub{font-size:.58em;font-weight:450;letter-spacing:0;margin-top:12px;opacity:.82;line-height:1.2}
`;
export function markup(a, assetBase = "") {
  const style =
    "left:" +
    a.x +
    "px;top:" +
    a.y +
    "px;width:" +
    a.w +
    "px;height:" +
    a.h +
    "px;background:" +
    a.fill +
    ";color:" +
    a.color +
    ";font-size:" +
    a.fontSize +
    "px;border-radius:" +
    (a.type === "circle" ? 999 : (a.radius ?? 24)) +
    "px;" +
    (a.weight ? "font-weight:" + a.weight + ";" : "") +
    (a.align ? "text-align:" + a.align + ";" : "") +
    (a.type === "group"
      ? "background:transparent;overflow:" +
        (a.clip ? "hidden" : "visible") +
        ";"
      : "");
  const attr =
    'id="' +
    esc(a.id) +
    '" data-object="' +
    esc(a.id) +
    '" class="obj ' +
    esc(a.type) +
    '" style="' +
    style +
    '"';
  if (a.type === "group" || a.type === "shape")
    return "<div " + attr + "></div>";
  if (a.type === "path")
    return "<div " + attr + ">" + vectorMarkup(a) + "</div>";
  if (a.type === "arrow") {
    const p = a.flipX
      ? "M 95 10 L 8 90 M 25 88 L 8 90 L 10 72"
      : "M 5 10 L 92 90 M 73 87 L 92 90 L 90 70";
    return (
      "<div " +
      attr +
      '><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="' +
      p +
      '" fill="none" stroke="currentColor" stroke-width="3.5" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/></svg></div>'
    );
  }
  if (a.type === "image")
    return (
      "<div " +
      attr +
      '><img alt="' +
      esc(a.text) +
      '" src="' +
      esc(assetBase + a.src) +
      '"/></div>'
    );
  return (
    "<div " +
    attr +
    "><span data-key>" +
    esc(a.text) +
    "</span>" +
    (a.sub ? '<span class="sub">' + esc(a.sub) + "</span>" : "") +
    "</div>"
  );
}
export function tree(s, base = "", parent = "", design = false) {
  return s.objects
    .filter((a) => (a.parent || "") === parent)
    .map((a) => {
      const children = tree(s, base, a.id, design);
      const body = markup(a, base)
        .replace('id="' + a.id + '" ', "")
        .replace(/<\/div>$/, () => children + "</div>");
      if (design) return body;
      return (
        '<div data-pose="' +
        a.id +
        '" style="position:absolute;inset:0;transform-origin:' +
        (a.x + a.w / 2) +
        "px " +
        (a.y + a.h / 2) +
        'px">' +
        body +
        "</div>"
      );
    })
    .join("");
}
export function compile(p, base = "") {
  const [width, height] = dimensions(p);
  validate(p);
  let at = 0;
  const schedule = p.scenes.map((s) => ({
    start: at,
    end: (at += s.duration),
    id: s.id,
  }));
  const scenes = p.scenes
    .map(
      (s) =>
        '<section class="world" id="world-' +
        esc(s.id) +
        '" style="visibility:hidden;width:' +
        width +
        "px;height:" +
        height +
        "px;background:" +
        (s.background || "#fbfaf7") +
        '">' +
        tree(s, base) +
        "</section>",
    )
    .join("\n");
  const data = JSON.stringify({
    scenes: p.scenes,
    schedule,
    duration: at,
  }).replace(/</g, "\\u003c");
  return (
    '<!doctype html><html><head><meta charset="utf-8"><title>' +
    esc(p.title) +
    "</title><style>*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#fbfaf7}" +
    objectCSS +
    "</style></head><body>" +
    scenes +
    '<script src="/__kit__/oil-runtime.js"></script><script type="application/json" id="plan">' +
    data +
    "</script><script>\n" +
    `const initialPose=${JSON.stringify(initialPose)};
 const axes=${JSON.stringify(axes)};
 ${progress.toString()}
 ${pose.toString()}
 ${animate.toString()}
 const plan=JSON.parse(document.getElementById('plan').textContent);
 window.DURATION=plan.duration;
 const engines=plan.scenes.map(s=>{
   const el=document.getElementById('world-'+s.id);
   const F=OilKit.shots(el,{drift:0,blur:0.03,bounds:true});
   for(const a of s.objects){
     if(a.motion==='none')continue;
     const node=el.querySelector('[data-object="'+a.id+'"]');
     let opts={at:a.at,sound:false};
     if(a.motion==='draw')Object.assign(opts,{from:'left',tug:false,inside:true});
     if(a.motion==='stack')Object.assign(opts,{tilt:4});
     F[a.motion](node,opts);
   }
   for(const c of s.camera||[]){
     const opts={at:c.at,fill:c.fill,sound:false,hold:0.4};
     if(c.type==='wide')F.wide({...opts,fill:c.fill});
     else {const node=el.querySelector('[data-object="'+c.target+'"]');if(node)F[c.type](node,opts);}
   }
   if(!s.camera?.length)F.wide({at:0,fill:1,sound:false});
   const poses=s.objects.filter(a=>a.keys?.length||a.in!=null||a.out!=null).map(a=>[el.querySelector('[data-pose="'+a.id+'"]'),a]);
   return {el,F,poses};
 });
 window.renderAt=t=>{
   t=Math.max(0,Math.min(plan.duration-0.0001,t));
   let n=plan.schedule.findIndex(s=>t>=s.start&&t<s.end);if(n<0)n=plan.schedule.length-1;
   engines.forEach((e,i)=>{e.el.style.visibility=i===n?'visible':'hidden';e.el.style.zIndex=i===n?10:0;});
   const time=t-plan.schedule[n].start;
   for(const [el,a] of engines[n].poses)animate(el,a,time);
   engines[n].F.render(time);
   return n;
 };
 window.renderAt.oilSynchronous=true;
 window.renderAt(0);
 window.addEventListener('resize',()=>window.renderAt(window.__studioTime||0));
 window.addEventListener('message',e=>{if(e.origin!==window.origin||e.source!==window.parent||e.data?.type!=='oil-seek')return;window.__studioTime=Number(e.data.t)||0;window.renderAt(window.__studioTime)});
 ` +
    "</script></body></html>"
  );
}
export function enforceLocks(before, after, scope = {}) {
  if (before.id !== after.id) throw Error("Project id cannot change");
  for (const s of before.scenes)
    for (const a of s.objects) {
      const next = after.scenes
        .find((t) => t.id === s.id)
        ?.objects.find((b) => b.id === a.id);
      if (ancestorLocked(s, a) && stable(a) !== stable(next))
        throw Error("Locked object " + a.id + " cannot be changed");
      if (
        scope.objectId &&
        (scope.sceneId !== s.id || scope.objectId !== a.id) &&
        stable(a) !== stable(next)
      )
        throw Error("Outside selected object " + a.id);
    }
  if (scope.objectId) {
    if (before.scenes.length !== after.scenes.length)
      throw Error("Object edit cannot add scenes");
    for (const s of before.scenes) {
      const n = after.scenes.find((x) => x.id === s.id);
      if (!n || s.objects.length !== n.objects.length)
        throw Error("Object edit cannot add or remove objects");
    }
  }
  return validate(after);
}
