import { project } from "./effects.js";

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const tilt = (a, b) =>
  Math.atan2((b[1] - a[1]) * Math.sign(b[0] - a[0]), Math.abs(b[0] - a[0]));

// Pose landmarks 11/12 are shoulders, 23/24 are hips. Ignore unreliable
// extremities independently so a seated user can still wear the upper suit.
export function bodyFrame(points, aspect, width, height) {
  if (!points || !Number.isFinite(aspect) || aspect <= 0 || !width || !height)
    return null;
  const pt = (i) => {
    const p = points[i];
    return p &&
      (p.visibility ?? 1) > 0.42 &&
      Number.isFinite(p.x) &&
      Number.isFinite(p.y)
      ? project(p, aspect, width, height)
      : null;
  };
  const left = pt(11),
    right = pt(12);
  if (!left || !right) return null;
  const center = middle(left, right);
  const span = length(left, right);
  if (
    span < Math.min(width, height) * 0.07 ||
    span > Math.max(width, height) * 2
  )
    return null;
  const angle = tilt(left, right);
  // Resolve the hip midpoint along the shoulder line and perpendicular to
  // it so the waist can shift independently when the wearer leans.
  const hipA = pt(23),
    hipB = pt(24);
  let torso = span * 1.23,
    lean = 0;
  if (hipA && hipB) {
    const [x, y] = middle(hipA, hipB);
    const dx = x - center[0],
      dy = y - center[1];
    lean = clamp(
      dx * Math.cos(angle) + dy * Math.sin(angle),
      -span * 0.55,
      span * 0.55,
    );
    torso = clamp(
      dy * Math.cos(angle) - dx * Math.sin(angle),
      span * 0.84,
      span * 1.75,
    );
  }
  const nose = pt(0);
  let head = null;
  if (nose) {
    const earA = pt(7),
      earB = pt(8),
      eyeA = pt(2),
      eyeB = pt(5);
    const ears = earA && earB ? length(earA, earB) : 0;
    const eyes = eyeA && eyeB ? length(eyeA, eyeB) : 0;
    const radius = clamp(
      Math.max(ears * 0.66, eyes * 1.54),
      span * 0.205,
      span * 0.34,
    );
    const axis = ears ? middle(earA, earB) : nose;
    head = {
      x: axis[0] * 0.62 + nose[0] * 0.38,
      y: nose[1] - radius * 0.17,
      radius,
      angle: eyes ? tilt(eyeA, eyeB) : angle,
      yaw: clamp((nose[0] - axis[0]) / radius, -0.62, 0.62),
    };
  }
  const sides = [0, 1].map((i) => ({
    shoulder: pt(11 + i),
    elbow: pt(13 + i),
    wrist: pt(15 + i),
    hand: pt(19 + i),
    hip: pt(23 + i),
    knee: pt(25 + i),
    ankle: pt(27 + i),
    foot: pt(31 + i),
  }));
  return { center, span, angle, torso, lean, head, sides };
}
