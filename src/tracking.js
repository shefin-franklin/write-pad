import { pose } from "./camera.js";

// Compare in units of video height so horizontal motion is scaled correctly.
function distance(a, b, aspect) {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

export function palm(hand) {
  const mean = (axis) =>
    (hand[0][axis] * 2 +
      hand[5][axis] +
      hand[9][axis] +
      hand[13][axis] +
      hand[17][axis]) /
    6;
  return { x: mean("x"), y: mean("y") };
}

function smooth(hand, previous, aspect, dt) {
  if (!previous) return hand;
  // A short time constant on fast movements keeps the effect near the hand.
  const delta = distance(palm(hand), palm(previous), aspect);
  const weight = 1 - Math.exp(-dt / (95 - 75 * Math.min(1, delta / 0.085)));
  return hand.map((p, i) => ({
    x: previous[i].x + (p.x - previous[i].x) * weight,
    y: previous[i].y + (p.y - previous[i].y) * weight,
  }));
}

export const HOLD_MS = 180;

// Only used by Power FX. Pen gestures stay responsive on the drawing board.
export function trackEffects(last, hands, aspect, now) {
  if (last && (now - last.seen > 450 || aspect !== last.aspect)) last = null;
  // Overlapping detections of the same palm should not produce a second effect.
  const pair =
    hands.length >= 2 &&
    distance(palm(hands[0]), palm(hands[1]), aspect) > 0.045;
  if (
    !hands.length ||
    (last?.hands.length === 2 && !pair && now - last.seen < HOLD_MS)
  ) {
    return last && now - last.seen < HOLD_MS ? last : null;
  }
  const next = hands.slice(0, pair ? 2 : 1);
  const old = last?.hands.length === next.length ? last.hands : null;
  // MediaPipe can swap its results even when neither hand has moved.
  if (pair && old) {
    const cost = (i, j) => distance(palm(next[i]), palm(old[j]), aspect);
    if (cost(0, 1) + cost(1, 0) < cost(0, 0) + cost(1, 1)) next.reverse();
  }
  const filtered = next.map((hand, i) =>
    smooth(hand, old?.[i], aspect, Math.max(8, now - (last?.seen ?? now))),
  );
  const candidate = pair ? "Energy ball" : pose(next[0], aspect, last?.gesture);
  const since = candidate === last?.candidate ? last.since : now;
  // Ignore isolated misclassifications without delaying a newly visible hand.
  const gesture = old && now - since < 70 ? last.gesture : candidate;
  return { hands: filtered, aspect, gesture, candidate, since, seen: now };
}

// Follow quick movements immediately while attenuating fingertip tremor.
export function pointerPosition(previous, x, y, w, h) {
  const clamp = (p, size) => Math.min(size - 2, Math.max(2, p));
  const d = Math.hypot(x - previous.x, y - previous.y);
  const weight = Number.isFinite(d) ? Math.min(0.75, 0.28 + d / 125) : 1;
  return {
    x: clamp((previous.x ?? x) * (1 - weight) + x * weight, w),
    y: clamp((previous.y ?? y) * (1 - weight) + y * weight, h),
  };
}

// Measure a dropout from the first missed frame. Slow inference alone should
// not finish the stroke. A stalled stream must still release the drawing tool.
export function holdStroke({ down, seen, missingSince }, now) {
  return Boolean(
    down && seen && now - seen < 450 && now - missingSince < HOLD_MS,
  );
}
