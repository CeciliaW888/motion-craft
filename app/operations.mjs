import {
  validate,
  makeScene,
  makeObject,
  enforceLocks,
  stable,
} from "./scene.mjs";
import { retime, ancestorLocked } from "./motion.mjs";
export const layerFields =
  "text sub x y w h fill color fontSize radius motion at keys in out parent clip align weight flipX src contours strokeWidth filled".split(
    " ",
  );
export const sceneFields =
  "title say see move keep background duration camera".split(" ");
export function checkScope(p, scope) {
  if (scope?.kind === "project" && !scope.sceneId && !scope.objectId) return;
  const s = p.scenes.find((s) => s.id === scope?.sceneId);
  if (s && scope.kind === "scene" && !scope.objectId) return;
  if (
    s &&
    scope.kind === "object" &&
    s.objects.some((a) => a.id === scope.objectId)
  )
    return;
  throw Error("Select a valid AI scope");
}
export function applyOperations(before, ops, scope = { kind: "project" }) {
  checkScope(before, scope);
  if (!Array.isArray(ops) || !ops.length || ops.length > 250)
    throw Error("Expected 1 to 250 changes");
  const p = structuredClone(before);
  for (const op of ops) {
    const { kind, sceneId, objectId, values = {} } = op;
    if (!values || typeof values !== "object" || Array.isArray(values))
      throw Error("Invalid properties");
    if (scope.kind !== "project" && sceneId !== scope.sceneId)
      throw Error("Outside selected scene");
    if (
      scope.kind === "object" &&
      (kind !== "edit" || objectId !== scope.objectId)
    )
      throw Error("Outside selected object");
    const fields =
      kind === "scene" || kind === "addScene"
        ? sceneFields
        : kind === "add"
          ? [...layerFields, "type"]
          : layerFields;
    for (const k of Object.keys(values))
      if (!fields.includes(k)) throw Error("Unsupported field " + k);
    let s = p.scenes.find((s) => s.id === sceneId);
    if (kind === "addScene") {
      if (scope.kind !== "project" || s) throw Error("Cannot add that scene");
      s = makeScene(sceneId, values.title);
      s.objects = [];
      p.scenes.push(s);
    }
    if (!s) throw Error("Unknown scene");
    if (kind === "scene" || kind === "addScene") {
      if ("duration" in values) retime(s, values.duration);
      Object.assign(s, values);
      continue;
    }
    const a = s.objects.find((a) => a.id === objectId);
    if (kind === "add") {
      if (a) throw Error("Duplicate layer");
      s.objects.push(makeObject(objectId, values.type, values));
      continue;
    }
    if (!a || ancestorLocked(s, a)) throw Error("Unknown or locked layer");
    if (kind === "edit") {
      for (const [k, v] of Object.entries(values)) {
        if (v === null && ["in", "out", "parent", "keys"].includes(k))
          delete a[k];
        else a[k] = v;
      }
    } else if (kind === "remove") {
      s.objects = s.objects.filter((x) => x !== a);
      s.camera = s.camera?.filter((c) => c.target !== objectId);
    } else throw Error("Unknown edit");
  }
  enforceLocks(before, p, scope);
  for (const s of before.scenes)
    for (const a of s.objects)
      if (a.locked) {
        for (let n = a; n; n = s.objects.find((o) => o.id === n.parent)) {
          const after = p.scenes
            .find((q) => q.id === s.id)
            .objects.find((q) => q.id === n.id);
          if (stable(n) !== stable(after)) throw Error("Protected group");
        }
      }
  return validate(p);
}
export function parseChanges(list) {
  return list.map(({ kind, sceneId, objectId, properties }) => ({
    kind,
    sceneId,
    objectId,
    values: JSON.parse(properties),
  }));
}
