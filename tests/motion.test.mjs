import test from "node:test";
import assert from "node:assert/strict";
import { compile, validate, boardFrom, fromBoard } from "../app/scene.mjs";
import { applyOperations, parseChanges } from "../app/operations.mjs";
import { migrate, pose, initialPose, retime } from "../app/motion.mjs";
import { example } from "../app/examples.mjs";
const product = () => example("product", "product");
const scope = { kind: "object", sceneId: "s1", objectId: "place0" };
const op = {
  kind: "edit",
  sceneId: "s1",
  objectId: "place0",
  values: { text: "New label" },
};
test("version migration is non-mutating and native board preserves all layers", () => {
  const p = product();
  delete p.version;
  const q = migrate(p);
  assert.equal(p.version, undefined);
  assert.equal(q.version, 2);
  assert.deepEqual(fromBoard(boardFrom(q), q.id), q);
  assert.throws(() => migrate({ ...q, version: 3 }));
});
test("nested group cycles and out-of-range keys rejected", () => {
  const p = product(),
    a = p.scenes[0].objects.find((a) => a.type === "group");
  a.parent = a.id;
  assert.throws(() => validate(p));
  delete a.parent;
  a.keys[0].opacity = 2;
  assert.throws(() => validate(p));
});
test("interpolation is random-access and scene retiming preserves relative positions", () => {
  const a = {
    at: 0,
    keys: [{ ...initialPose, time: 2, dx: 100, ease: "ease-in" }],
  };
  assert.equal(pose(a, 2).dx, 100);
  assert.equal(pose(a, 1).dx, 12.5);
  assert.equal(pose(a, 0).dx, 0);
  retime({ objects: [a], duration: 4 }, 8);
  assert.equal(pose(a, 2).dx, 12.5);
});
test("scope prevents edits to adjacent layers and rejects stale selections", () => {
  const p = product();
  const after = applyOperations(p, [op], scope);
  assert.equal(
    after.scenes[0].objects.find((a) => a.id === "place0").text,
    "New label",
  );
  assert.notDeepEqual(p, after);
  assert.throws(() =>
    applyOperations(p, [{ ...op, objectId: "place1" }], scope),
  );
  assert.throws(() => applyOperations(p, [op], {}));
  assert.throws(() =>
    applyOperations(p, [op], { ...scope, objectId: "missing" }),
  );
  assert.throws(() =>
    applyOperations(p, [{ ...op, values: { locked: false } }], scope),
  );
  assert.throws(() =>
    applyOperations(p, [{ ...op, values: { id: "other" } }], scope),
  );
});
test("agent cannot modify locked descendants, parents or sibling scenes", () => {
  const p = product(),
    s = p.scenes[0],
    group = s.objects.find((a) => a.id === "phone");
  group.locked = true;
  assert.throws(() => applyOperations(p, [op], scope));
  group.locked = false;
  s.objects.find((a) => a.id === "place0").locked = true;
  assert.throws(() =>
    applyOperations(p, [{ ...op, objectId: "phone", values: { x: 5 } }]),
  );
  assert.throws(() =>
    applyOperations(p, [{ ...op, kind: "addScene", sceneId: "s2" }], {
      kind: "scene",
      sceneId: "s1",
    }),
  );
});
test("agent and inspector share the same validated operations", () => {
  const p = product();
  const ops = parseChanges([{ ...op, properties: JSON.stringify(op.values) }]);
  assert.deepEqual(
    applyOperations(p, ops, scope),
    applyOperations(p, [op], scope),
  );
});
test("all example aspect ratios and poses compile with escaped text", () => {
  for (const kind of ["product", "type", "data"]) {
    const p = example(kind, kind);
    p.scenes[0].objects[0].text = "</script><script>invalid</script>";
    const html = compile(p);
    assert.ok(!html.includes("<script>invalid"));
    assert.match(html, /data-pose/);
  }
});
