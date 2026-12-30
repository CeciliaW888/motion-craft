import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { planDirection, feedbackFor } from "../app/direction.mjs";
import { decodeImages, stageImages } from "../art-images.mjs";

test("Direction uses a single style and correctly labels the model attachments", () => {
  const prompt = planDirection({
    preset: "atlas",
    note: "Hold the title",
    images: [
      { kind: "reference", data: "never-embed-image-data" },
      { kind: "proposal", time: 1.5 },
    ],
  });
  assert.match(prompt, /Atlas/);
  assert.match(prompt, /Hold the title/);
  assert.match(prompt, /Image 2 — proposed frame at 1.50s/);
  assert.doesNotMatch(prompt, /never-embed-image-data/);
});
test("Reject malformed references, unbounded captures and unsupported presets", () => {
  assert.throws(() => planDirection({ preset: "constructor" }));
  assert.throws(() =>
    planDirection({ images: Array(4).fill({ kind: "reference" }) }),
  );
  assert.throws(() =>
    planDirection({ images: Array(4).fill({ kind: "frame", time: 0 }) }),
  );
  assert.throws(() =>
    planDirection({ images: [{ kind: "frame", time: Infinity }] }),
  );
  assert.throws(() => decodeImages([{ data: "<svg>" }]));
  assert.throws(() => decodeImages([{ data: "A".repeat(2_800_001) }]));
});
test("Review feedback obeys scope and excludes resolved issues", () => {
  const added = [
    { sceneId: "s", id: "title", reason: "Clipped", time: 1 },
    { sceneId: "t", id: "title", reason: "Other scene", time: 1 },
    { sceneId: "s", id: "pic", reason: "Other layer", time: 1 },
  ];
  const feedback = feedbackFor(
    { added, resolved: [{ reason: "Resolved" }] },
    { kind: "object", sceneId: "s", objectId: "title" },
    "Hold longer",
    { timing: "Needs work" },
    1.35,
  );
  assert.match(feedback, /Clipped/);
  assert.match(feedback, /Hold longer/);
  assert.match(feedback, /timing: Needs work/);
  assert.doesNotMatch(feedback, /Other|Resolved/);
});
test("Each CLI image has a unique path and is removed on completion", () => {
  const buffers = [Buffer.from("first"), Buffer.from("second")],
    staged = stageImages(buffers);
  try {
    assert.equal(staged.args[0], "--image");
    assert.equal(staged.args[2], "--image");
    assert.deepEqual(readFileSync(staged.args[1]), buffers[0]);
    assert.deepEqual(readFileSync(staged.args[3]), buffers[1]);
  } finally {
    staged.cleanup();
  }
  assert.ok(!existsSync(staged.args[1]) && !existsSync(staged.args[3]));
});
