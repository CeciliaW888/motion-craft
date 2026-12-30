import { projects } from "../projects-dir.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  validate,
  compile,
  boardFrom,
  fromBoard,
  enforceLocks,
} from "../app/scene.mjs";
const fresh = () =>
  JSON.parse(
    fs.readFileSync(
      projects + "/ontology/scene.json",
    ),
  );
test("demo is valid, complete and under a minute", () => {
  const p = fresh();
  assert.equal(validate(p), p);
  assert.equal(p.scenes.length, 4);
  assert.ok(p.scenes.reduce((n, s) => n + s.duration, 0) < 60);
});
test("compiler emits genuine OilKit hooks and deterministic renderAt", () => {
  const h = compile(fresh());
  assert.match(h, /OilKit\.shots/);
  assert.match(h, /window\.renderAt/);
  assert.match(h, /window\.DURATION/);
  assert.match(h, /oil-runtime\.js/);
  assert.match(h, /F\[a\.motion\]/);
});
test("board roundtrip supports scenes and narration", () => {
  const p = fresh(),
    b = boardFrom(p),
    q = fromBoard(b, "test");
  assert.equal(q.scenes.length, 4);
  assert.equal(q.scenes[0].say, p.scenes[0].say);
  validate(q);
});
test("reject illegal motion and unsafe asset", () => {
  let p = fresh();
  p.scenes[0].objects[0].motion = "eval";
  assert.throws(() => validate(p));
  p = fresh();
  p.scenes[0].objects[0].type = "image";
  p.scenes[0].objects[0].src = "assets/../x.svg";
  assert.throws(() => validate(p));
});
test("agent cannot touch locked objects", () => {
  const p = fresh();
  p.scenes[0].objects[0].locked = true;
  const q = structuredClone(p);
  q.scenes[0].objects[0].text = "edit";
  assert.throws(() => enforceLocks(p, q));
});
test("selected object scope rejects other object edits", () => {
  const p = fresh(),
    q = structuredClone(p);
  q.scenes[0].objects[1].text = "edit";
  assert.throws(() =>
    enforceLocks(p, q, {
      sceneId: p.scenes[0].id,
      objectId: p.scenes[0].objects[0].id,
    }),
  );
  q.scenes[0].objects[1].text = p.scenes[0].objects[1].text;
  q.scenes[0].objects[0].text = "edit";
  assert.equal(
    enforceLocks(p, q, {
      sceneId: p.scenes[0].id,
      objectId: p.scenes[0].objects[0].id,
    }),
    q,
  );
});
