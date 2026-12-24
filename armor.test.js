import test from "node:test";
import assert from "node:assert/strict";
import { bodyFrame } from "./src/armorDrawing.js";

function shoulders() {
  const points = [];
  points[11] = { x: 0.375, y: 0.25 };
  points[12] = { x: 0.625, y: 0.25 };
  return points;
}

test("armor and effects share the mirrored cover crop on portrait screens", () => {
  const points = shoulders();
  const frame = bodyFrame(points, 2, 500, 800);
  assert.deepEqual(frame.center, [250, 200]);
  assert.deepEqual(frame.sides[0].shoulder, [450, 200]);
  assert.deepEqual(frame.sides[1].shoulder, [50, 200]);
  assert.equal(frame.span, 400);
  assert.equal(frame.head, null);
  assert.equal(frame.sides[0].elbow, null);
  assert.equal(frame.lean, 0);
});

test("lost or unreliable shoulders cannot anchor a suit", () => {
  const points = shoulders();
  for (const shoulder of [
    undefined,
    points[11],
    { x: NaN, y: 0.25 },
    { x: 0.625, y: 0.25, visibility: 0.1 },
  ]) {
    points[12] = shoulder;
    assert.equal(bodyFrame(points, 2, 800, 400), null);
  }
  assert.equal(bodyFrame(shoulders(), 0, 800, 400), null);
});

test("head tilt and waist motion are independent of the shoulders", () => {
  const points = shoulders();
  points[0] = { x: 0.5, y: 0.12 };
  points[2] = { x: 0.475, y: 0.11 };
  points[5] = { x: 0.525, y: 0.09 };
  points[23] = { x: 0.375, y: 0.875 };
  points[24] = { x: 0.5, y: 0.875 };
  const frame = bodyFrame(points, 2, 800, 400);
  assert.equal(frame.head.x, 400);
  assert.ok(frame.head.angle > 0 && frame.head.angle < Math.PI / 4);
  assert.equal(Math.abs(frame.angle), 0);
  assert.equal(frame.torso, 250);
  assert.equal(frame.lean, 50);
  points[24].visibility = 0.2;
  points[0].visibility = 0.2;
  const seated = bodyFrame(points, 2, 800, 400);
  assert.equal(seated.lean, 0);
  assert.equal(seated.head, null);
  assert.equal(seated.span, frame.span);
});
