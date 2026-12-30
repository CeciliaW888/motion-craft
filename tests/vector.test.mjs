import { test } from "node:test";
import assert from "node:assert/strict";
import { example } from "../app/examples.mjs";
import { pose, progress, validCurve } from "../app/motion.mjs";
import { validate, compile, boardFrom, fromBoard } from "../app/scene.mjs";
import { pathData, splitSegment, validateVector } from "../app/vector.mjs";
import { applyOperations } from "../app/operations.mjs";
import { compareFlags, sampleTimes, reviewStart } from "../app/review.mjs";

const scene = () => example("vector", "sample");
const trail = (p) => p.scenes[0].objects.find((o) => o.id === "hiking-trail");
test("Cubic solver inverts time and supports anticipation and overshoot", () => {
  const c = [0.8, 0, 0.9, 1];
  assert.ok(progress(0.5, "bezier", c) < 0.2);
  assert.equal(progress(0, "bezier", c), 0);
  assert.equal(progress(1, "bezier", c), 1);
  assert.ok(progress(0.8, "bezier", [0.2, 1.8, 0.5, 1]) > 1);
  assert.ok(progress(0.15, "bezier", [0.35, -1, 0.4, 1]) < 0);
  assert.ok(!validCurve([2, 0, 1, 1]));
  assert.ok(!validCurve([0.6, NaN, 0.5, 1]));
});
test("Property curves preserve other channels and clamp opacity", () => {
  const a = {
    keys: [
      {
        time: 1,
        opacity: 0,
        dx: 100,
        dy: 100,
        scale: 1,
        angle: 0,
        ease: "linear",
        curves: { dx: [1 / 3, 0, 2 / 3, 0], opacity: [0.2, 2, 0.3, 2] },
      },
    ],
  };
  const v = pose(a, 0.5);
  assert.ok(Math.abs(v.dx - 12.5) < 0.001);
  assert.equal(v.dy, 50);
  assert.equal(v.opacity, 0);
  assert.equal(v.reveal, 1);
});
test("Midpoint insertion preserves exact cubic shape", () => {
  const c = {
    points: [
      [0, 0, 0, 0, 0, 1000],
      [1000, 0, 1000, 1000, 1000, 0],
    ],
    closed: false,
  };
  splitSegment(c, 0);
  assert.deepEqual(c.points[1], [500, 750, 250, 750, 750, 750]);
  assert.equal(
    pathData([c], 100, 100),
    "M0 0 C0 50 25 75 50 75 C75 75 100 50 100 0",
  );
  c.closed = true;
  splitSegment(c, 2);
  assert.equal(c.points.length, 4);
  assert.ok(pathData([c]).endsWith(" Z"));
});
test("Only finite bounded numeric geometry and valid Bézier controls reach the renderer", () => {
  for (const points of [
    [[0, 0]],
    [
      [0, 0],
      [1, 2, 3],
    ],
    [
      [0, 0],
      ["1", 0],
    ],
    [
      [0, 0],
      [NaN, 1],
    ],
    [
      [0, 1],
      [6000, 0],
    ],
  ]) {
    const a = trail(scene());
    a.contours = [{ points, closed: false }];
    assert.throws(() => validateVector(a));
  }
  const p = scene();
  trail(p).keys[1].curve = [0, 0, 7, 1];
  assert.throws(() => compile(p));
});
test("Native storyboard preserves the full vector scene", () => {
  const p = scene();
  assert.deepEqual(fromBoard(boardFrom(p), p.id), p);
  assert.match(compile(p), /fill-rule="evenodd"/);
  assert.equal(pose(trail(p), 0.35).reveal, 0);
  assert.equal(pose(trail(p), 4).reveal, 1);
});
test("Path edits through the proposal API honor locks and scope", () => {
  const p = scene(),
    a = trail(p),
    scope = { kind: "object", sceneId: "s1", objectId: a.id };
  const op = {
    ...scope,
    kind: "edit",
    values: {
      strokeWidth: 16,
      filled: true,
      contours: [
        {
          closed: true,
          points: [
            [3, 5],
            [900, 0],
            [900, 900],
          ],
        },
      ],
    },
  };
  assert.equal(trail(applyOperations(p, [op], scope)).strokeWidth, 16);
  a.locked = true;
  assert.throws(() => applyOperations(p, [op], scope));
});
test("Review flags compare by scene, object and reason, independent of sample time", () => {
  const p = scene();
  validate(p);
  const a = { sceneId: "s1", id: "tag", reason: "Small text", time: 1 };
  const b = { ...a, id: "origin" },
    c = { ...a, reason: "Text overflows layer" };
  const flags = compareFlags([a, b], [{ ...a, time: 2 }, c]);
  assert.deepEqual(flags.added, [c]);
  assert.deepEqual(flags.resolved, [b]);
  assert.equal(flags.retained.length, 1);
  assert.ok(sampleTimes(p).every((s) => s.time >= 0 && s.time < 5));
  assert.ok(reviewStart(p, [{ sceneId: "s1", objectId: "distance" }], 0) > 0);
});
