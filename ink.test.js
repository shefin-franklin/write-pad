import test from "node:test";
import assert from "node:assert/strict";
import { canResume, releaseDelay, sampleInk, startInk } from "./src/ink.js";

test("a single pinch sample does not confirm ink, but holding still makes a dot", () => {
  const ink = startInk([300, 180], 0);
  assert.equal(ink.confirmed, false);
  assert.equal(sampleInk(ink, [300, 180], 33), "draw");
  assert.equal(ink.confirmed, true);
  for (let i = 2; i <= 48; i++) {
    sampleInk(
      ink,
      [300 + 3 * Math.sin(i * 2), 180 + 4 * Math.sin(i * 1.4)],
      i * 33,
    );
    assert.ok(Math.hypot(ink.point[0] - 300, ink.point[1] - 180) < 1.7);
  }
});

test("fast horizontal strokes damp vertical tremor across frame rates", () => {
  for (const fps of [15, 30, 60]) {
    const ink = startInk([200, 300], 0);
    for (let i = 1; i <= fps; i++) {
      const x = 200 + (600 * i) / fps;
      assert.equal(
        sampleInk(ink, [x, 300 + 5 * Math.sin(i * 2.4)], (1000 * i) / fps),
        "draw",
      );
      assert.ok(Math.abs(ink.point[1] - 300) < 2.4);
      assert.ok(x - ink.point[0] < 12);
    }
  }
});

test("a tracking spike is ignored, sustained relocation ends the stroke", () => {
  const ink = startInk([400, 680], 0);
  sampleInk(ink, [416, 680], 33);
  const before = ink.point;
  assert.equal(sampleInk(ink, [950, 300], 66), "hold");
  assert.deepEqual(ink.point, before);
  assert.equal(sampleInk(ink, [448, 680], 99), "draw");
  assert.equal(ink.point[1], 680);
  assert.equal(sampleInk(ink, [1400, 200], 132), "hold");
  assert.equal(sampleInk(ink, [1410, 220], 165), "end");
  assert.equal(sampleInk(ink, [449, 680], 600), "end");
});

test("a short pinch interruption can resume locally without joining letters", () => {
  const ink = startInk([100, 100], 0);
  sampleInk(ink, [110, 100], 30);
  ink.lifted = 60;
  assert.equal(canResume(ink, [121, 104], 90), true);
  assert.equal(canResume(ink, [210, 100], 90), false);
  assert.equal(canResume(ink, [112, 100], 60 + releaseDelay), false);
});

test("smoothing levels trade small-motion response for steadiness", () => {
  const response = ["Light", "Balanced", "Strong"].map((level) => {
    const ink = startInk([50, 50], 0, level);
    sampleInk(ink, [58, 50], 33);
    return ink.point[0];
  });
  assert.ok(
    response[0] > response[1] && response[1] > response[2] && response[2] > 50,
  );
});
