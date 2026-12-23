import test from "node:test";
import assert from "node:assert/strict";
import { ballGeometry, project } from "./src/effects.js";
import { palm, trackEffects, holdStroke } from "./src/tracking.js";

function openHand(x, y = 0.45) {
  const points = Array.from({ length: 21 }, () => ({ x, y }));
  points[0].y += 0.15;
  points[4].x += 0.1;
  for (const i of [8, 12, 16, 20]) points[i].y -= 0.12;
  return points;
}

test("the energy ball follows the mirrored midpoint and scales with separation", () => {
  const left = openHand(0.2);
  const right = openHand(0.6);
  const map = (hand) => project(palm(hand), 2, 1000, 500);
  const ball = ballGeometry(map(left), map(right), 1000, 500);
  assert.equal(ball.x, 600);
  assert.ok(Math.abs(ball.y - 250) < 1e-6);
  assert.ok(
    ball.radius > ballGeometry(map(left), map(openHand(0.4)), 1000, 500).radius,
  );
  assert.ok(ballGeometry([0, 0], [1000, 0], 1000, 500).radius < 250);
});

test("hand order swaps do not collapse the ball or switch single-hand effects", () => {
  const left = openHand(0.2),
    right = openHand(0.8);
  const start = trackEffects(null, [left, right], 1, 0);
  const swap = trackEffects(start, [right, left], 1, 40);
  assert.equal(swap.gesture, "Energy ball");
  assert.deepEqual(swap.hands, start.hands);
  assert.equal(trackEffects(swap, [left], 1, 80), swap);
  assert.equal(trackEffects(swap, [], 1, 120), swap);
  assert.equal(trackEffects(swap, [left], 1, 260).gesture, "Palm");
  assert.equal(trackEffects(swap, [], 1, 260), null);
});

test("palm tracking damps jitter, follows large movement and resets after a pause", () => {
  const first = trackEffects(null, [openHand(0.5)], 1, 0);
  const still = trackEffects(first, [openHand(0.51)], 1, 30);
  assert.ok(palm(still.hands[0]).x < 0.505);
  const moving = trackEffects(still, [openHand(0.8)], 1, 60);
  assert.ok(palm(moving.hands[0]).x > 0.7);
  const restarted = trackEffects(moving, [openHand(0.25)], 1, 850);
  assert.deepEqual(restarted.hands[0], openHand(0.25));
});

test("one misclassified frame does not interrupt a beam", () => {
  const hand = openHand(0.5);
  const closed = hand.map((p) => ({ ...p }));
  for (const i of [8, 12, 16, 20]) closed[i].y = 0.45;
  const start = trackEffects(null, [hand], 1, 0);
  const glitch = trackEffects(start, [closed], 1, 50);
  assert.equal(glitch.gesture, "Palm");
  assert.equal(trackEffects(glitch, [hand], 1, 90).gesture, "Palm");
  assert.equal(trackEffects(glitch, [closed], 1, 160).gesture, "Fist");
});

test("duplicate palm detection does not create a phantom two-hand effect", () => {
  const result = trackEffects(null, [openHand(0.5), openHand(0.51)], 1, 0);
  assert.equal(result.hands.length, 1);
  assert.equal(result.gesture, "Palm");
});

test("one missed frame at low frame rates preserves the stroke but a stall releases it", () => {
  const stroke = { down: true, seen: 100, missingSince: 250 };
  assert.equal(holdStroke(stroke, 250), true);
  assert.equal(holdStroke(stroke, 340), true);
  assert.equal(holdStroke(stroke, 460), false);
  assert.equal(holdStroke({ ...stroke, missingSince: 600 }, 600), false);
  assert.equal(holdStroke({ ...stroke, down: false }, 280), false);
});
