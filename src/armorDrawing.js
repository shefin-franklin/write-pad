import { project } from "./effects.js";

const tau = 2 * Math.PI;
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

// Camera-free fitting preview in the same joint coordinates as the live suit.
export function previewFrame(w, h) {
  const span = Math.min(w * 0.57, h * 0.72);
  const y = h * 0.63,
    x = w * 0.5;
  return {
    center: [x, y],
    span,
    angle: 0,
    torso: span * 1.27,
    lean: 0,
    head: { x, y: y - span * 0.425, radius: span * 0.245, angle: 0, yaw: 0 },
    sides: [-1, 1].map((sign) => ({
      shoulder: [x + sign * span * 0.5, y],
      elbow: [x + sign * span * 0.68, y + span * 0.65],
      wrist: [x + sign * span * 0.73, y + span * 1.3],
    })),
  };
}

const dark = "#081420",
  steel = "#344658",
  pale = "#ccd9e0",
  orange = "#ff6224",
  ion = "#49f9ff";
function metal(c, a, b, colors, vertical = false) {
  const g = vertical
    ? c.createLinearGradient(0, a, 0, b)
    : c.createLinearGradient(a, 0, b, 0);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function plate(c, points, fill, border = dark, line = 1.4) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (border) {
    c.lineWidth = line;
    c.strokeStyle = border;
    c.stroke();
  }
}
function ring(c, r, color, width, from = 0, to = tau) {
  c.beginPath();
  c.arc(0, 0, r, from, to);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function halves(c, fn) {
  c.save();
  fn();
  c.scale(-1, 1);
  fn();
  c.restore();
}
function emitter(c, r, time) {
  c.save();
  c.scale(r / 20, r / 20);
  plate(
    c,
    [-24, 0, -12, -21, 12, -21, 24, 0, 12, 21, -12, 21],
    dark,
    "#91a5b4",
    1.5,
  );
  ring(c, 17, steel, 5);
  for (let i = 0; i < 12; i++) {
    const start = (i * tau) / 12 + time * 0.62;
    ring(c, 17, i % 3 ? ion : orange, 2.5, start, start + 0.36);
  }
  ring(c, 12, "#89faff", 1);
  const rad = c.createRadialGradient(0, 0, 0, 0, 0, 30);
  for (const [s, color] of [
    [0, "white"],
    [0.22, "#efffff"],
    [0.33, ion],
    [0.45, "#13cafa88"],
    [1, "#00ffff00"],
  ])
    rad.addColorStop(s, color);
  c.fillStyle = rad;
  c.fillRect(-30, -30, 60, 60);
  c.restore();
}

function mask(c, { x, y, angle, radius, yaw }) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(radius / 50, radius / 50);
  const shell = metal(c, -50, 50, [
    "#405469",
    "#abb9c8",
    "#ecf5ff",
    "#92a5b6",
    "#1c2c43",
  ]);
  const glass = metal(
    c,
    -23,
    22,
    ["#082737", "#17657a", "#071727", "#010910"],
    true,
  );
  plate(
    c,
    [
      -47, -34, -31, -57, -13, -63, 13, -63, 31, -57, 47, -34, 50, 8, 40, 43,
      17, 62, -17, 62, -40, 43, -50, 8,
    ],
    shell,
    dark,
    3,
  );
  halves(c, () => {
    plate(c, [14, -61, 28, -57, 46, -33, 46, -14, 37, -29, 26, -39], steel);
    plate(c, [44, -24, 54, -15, 54, 14, 40, 31, 37, 8], dark, steel);
    plate(c, [47, -17, 51, -13, 51, 8, 45, 15], orange, null);
    plate(c, [46, 7, 38, 38, 18, 55, 15, 31], steel);
    plate(c, [18, 48, 38, 28, 38, 38, 22, 53], orange);
  });
  c.translate(yaw * 14, 0);
  plate(
    c,
    [
      -42, -23, -20, -31, 20, -31, 42, -23, 40, 3, 25, 24, 0, 37, -25, 24, -40,
      3,
    ],
    glass,
    dark,
    3,
  );
  plate(
    c,
    [-38, -23, -18, -29, 19, -29, 37, -22, 12, -23, -25, -15],
    "#ffffff40",
    null,
  );
  // One continuous luminous chevron behind a smoked face shield.
  for (const [thick, color] of [
    [9, "#00d6ff45"],
    [5, ion],
    [1.6, "white"],
  ]) {
    c.beginPath();
    c.moveTo(-39, -9);
    c.lineTo(-24, -6);
    c.lineTo(0, 7);
    c.lineTo(24, -6);
    c.lineTo(39, -9);
    c.lineWidth = thick;
    c.strokeStyle = color;
    c.stroke();
  }
  plate(c, [-9, -62, 9, -62, 6, -43, 0, -37, -6, -43], orange);
  plate(c, [-25, 24, 0, 36, 25, 24, 17, 47, 8, 57, -8, 57, -17, 47], dark);
  halves(c, () => {
    plate(c, [43, 5, 40, 24, 17, 46, 22, 27], pale);
    plate(c, [40, 12, 34, 25, 25, 31, 28, 25], orange, null);
    c.fillStyle = steel;
    for (let i = 0; i < 3; i++) c.fillRect(2, 39 + i * 4, 10 - i * 2, 2);
  });
  c.restore();
}

function torso(c, frame, time) {
  const { center, angle, span, torso: height, lean } = frame;
  c.save();
  c.translate(...center);
  c.rotate(angle);
  c.transform(span / 200, 0, lean / 250, height / 250, 0, 0);
  const shell = metal(c, 0, 108, [
    "#607789",
    "#cddae7",
    "#f4fbff",
    "#a2b3c3",
    "#536175",
  ]);
  const graphite = metal(c, 0, 95, ["#101b29", "#405165", "#0f1b2b"]);
  plate(
    c,
    [
      -47, -19, 47, -19, 102, 12, 65, 173, 67, 241, 0, 271, -67, 241, -65, 173,
      -102, 12,
    ],
    dark,
  );
  for (let i = 0; i < 4; i++) {
    c.save();
    c.translate(0, 112 + i * 32);
    halves(c, () => {
      plate(c, [0, 5, 66, -15, 61, 17, 0, 35], graphite);
      plate(c, [0, 4, 42, -8, 32, 13, 0, 25], steel);
      plate(c, [3, 6, 34, -3, 30, 0, 3, 9], "#a2bfce", null);
      plate(c, [52, 3, 64, -3, 62, 3, 51, 10], i % 2 ? orange : ion, null);
    });
    c.restore();
  }
  halves(c, () => {
    plate(c, [0, -15, 56, -35, 92, -20, 77, 10, 18, 36, 0, 22], graphite);
    plate(c, [13, -12, 57, -29, 85, -21, 69, -16, 24, 1], orange);
    plate(
      c,
      [8, 22, 73, -9, 105, 1, 85, 67, 62, 91, 18, 85, 0, 66],
      shell,
      dark,
      2,
    );
    plate(c, [11, 26, 75, -5, 94, 1, 72, 4, 21, 33], "#ffffffcc", null);
    plate(c, [28, 61, 91, 29, 83, 65, 64, 83, 18, 81], "#5a7084", "#344356", 1);
    plate(c, [40, 58, 89, 35, 85, 45, 39, 66], orange);
    plate(c, [28, 80, 82, 65, 69, 100, 0, 136, 0, 99], graphite);
    plate(c, [19, 99, 66, 81, 58, 91, 19, 107], ion);
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(55 + i * 7, 12 - i * 2.7);
      c.rotate(-0.4);
      c.fillStyle = dark;
      c.fillRect(0, 0, 4, 13);
      c.restore();
    }
  });
  plate(c, [-31, 30, 0, 16, 31, 30, 38, 62, 0, 100, -38, 62], steel);
  c.restore();
  c.save();
  c.translate(...center);
  c.rotate(angle);
  c.translate(lean * 0.216, height * 0.216);
  emitter(c, span * 0.134, time);
  c.restore();
}

function segment(c, from, to, width, accent) {
  if (!from || !to) return;
  const len = length(from, to);
  if (len < 2) return;
  c.save();
  c.translate(...from);
  c.rotate(Math.atan2(from[0] - to[0], to[1] - from[1]));
  c.scale(width / 50, len / 100);
  const outer = metal(c, -25, 25, [
    "#223247",
    "#72889e",
    "#eff6ff",
    "#9aacbb",
    "#283849",
  ]);
  const inner = metal(c, -25, 25, [dark, steel, "#566778", dark]);
  plate(c, [-21, -5, 21, -5, 19, 103, -19, 103], inner);
  plate(
    c,
    [-26, 10, -13, 1, 13, 1, 26, 10, 20, 73, 0, 89, -20, 73],
    accent ? outer : inner,
  );
  plate(c, [-21, 12, 0, 22, 21, 12, 18, 20, 0, 31, -18, 20], orange);
  plate(c, [-8, 32, 0, 37, 8, 32, 6, 72, 0, 79, -6, 72], dark);
  plate(c, [-2, 39, 2, 39, 2, 63, -2, 63], ion, null);
  plate(c, [-21, 80, 0, 90, 21, 80, 22, 95, 16, 99, -16, 99, -22, 95], outer);
  c.restore();
}

function pauldron(c, point, angle, span, sign) {
  c.save();
  c.translate(...point);
  c.rotate(angle);
  c.scale((sign * span) / 200, span / 200);
  const shell = metal(c, -20, 34, ["#ecf8fe", "#8093a7", "#213249"]);
  plate(c, [-23, -17, 0, -35, 27, -24, 41, 6, 38, 41, -10, 49, -18, 26], dark);
  plate(c, [-22, -16, -4, -34, 25, -27, 42, 7, 9, 21, -15, 18], shell);
  plate(c, [-22, -16, 5, -28, 26, -24, 35, -6, 9, -12, -12, -5], orange);
  plate(c, [-9, 23, 12, 25, 37, 13, 38, 22, 10, 35, -8, 32], steel);
  plate(c, [-6, 25, 10, 27, 32, 17, 32, 20, 10, 31, -6, 29], ion, null);
  c.restore();
}

export function drawArmor(c, frame, now) {
  const { span, center, head, sides, angle } = frame;
  c.save();
  c.lineJoin = "round";
  for (const side of sides) {
    const { hip, knee, ankle, foot, shoulder, elbow } = side;
    segment(c, hip, knee, span * 0.34, false);
    segment(c, knee, ankle, span * 0.27, true);
    segment(c, ankle, foot, span * 0.26, false);
    segment(c, shoulder, elbow, span * 0.27, false);
  }
  if (head) segment(c, [head.x, head.y], center, span * 0.32, false);
  torso(c, frame, now / 1000);
  for (const { shoulder } of sides)
    pauldron(c, shoulder, angle, span, shoulder[0] > center[0] ? 1 : -1);
  if (head) mask(c, head);
  for (const { elbow, wrist, hand } of sides) {
    segment(c, elbow, wrist, span * 0.26, true);
    segment(c, wrist, hand, span * 0.18, false);
  }
  c.restore();
}
