import { palm } from "./tracking.js";

// Screen coordinates follow the mirrored, cover-fitted video.
export function project(p, aspect, w, h) {
  const width = Math.max(w, h * aspect),
    height = width / aspect;
  return [w / 2 + (0.5 - p.x) * width, h / 2 + (p.y - 0.5) * height];
}

const tau = 2 * Math.PI;
const clamp = (n, low, high) => Math.max(low, Math.min(n, high));

export function ballGeometry(a, b, w, h) {
  const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return {
    x: (a[0] + b[0]) / 2,
    y: (a[1] + b[1]) / 2,
    radius: clamp(span * 0.33, 12, Math.min(w, h) * 0.32),
  };
}

function stroke(c, color, width) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function halo(c, x, y, r, colors) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, r);
  for (const [position, color] of colors)
    gradient.addColorStop(position, color);
  c.fillStyle = gradient;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

// Phase-continuous displacement keeps bolts attached at both endpoints.
function bolt(c, x, y, u, v, amplitude, t, width) {
  const dx = u - x,
    dy = v - y,
    len = Math.hypot(dx, dy) || 1;
  c.beginPath();
  for (let i = 0; i <= 48; i++) {
    const f = i / 48;
    const wave =
      Math.sin(i * 2.43 + t * 12 + Math.sin(i * 4.1)) +
      Math.sin(i * 0.48 - t * 7) +
      0.55 * Math.sin(i * 5 + t * 24);
    const offset = (amplitude * wave * Math.sin(Math.PI * f)) / len;
    c.lineTo(x + dx * f - dy * offset, y + dy * f + dx * offset);
  }
  stroke(c, "#2752ff55", width * 6);
  stroke(c, "#16aaffbc", width * 2.6);
  stroke(c, "#edffff", width);
}

function beam(c, x, y, angle, r, len, t) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const width = r * (0.34 + 0.015 * Math.sin(t * 9));
  const plume = c.createLinearGradient(0, -width * 3, 0, width * 3);
  const cap = c.createRadialGradient(0, 0, 0, 0, 0, width * 3);
  const colors = [
    "#ff340000",
    "#ff490045",
    "#ff6500c0",
    "#ffb439",
    "#fffeb9",
    "#fff",
  ];
  const stops = [0, 0.23, 0.36, 0.425, 0.455, 0.5];
  stops.forEach((f, i) => {
    cap.addColorStop(1 - 2 * f, colors[i]);
    plume.addColorStop(f, colors[i]);
    if (f !== 0.5) plume.addColorStop(1 - f, colors[i]);
  });
  c.fillStyle = cap;
  c.fillRect(-width * 3, -width * 3, width * 3, width * 6);
  c.fillStyle = plume;
  c.fillRect(0, -width * 3, len, width * 6);

  // Twisting strands and advancing bursts around a constant white core.
  for (let line = 0; line < 5; line++) {
    c.beginPath();
    for (let d = 0; d <= len; d += 12) {
      const phase = (d / r) * 2.4 - t * 9 + (tau * line) / 5;
      c.lineTo(
        d,
        Math.sin(phase) * width * (0.6 + 0.13 * Math.cos(d / r - t * 6)),
      );
    }
    stroke(c, "#ffbf5188", 3);
    stroke(c, "#fff9d0ce", 1);
  }
  for (let i = 0; i < 45; i++) {
    const f = (t * 0.88 + i * 0.618) % 1;
    const side = (i % 2 ? 1 : -1) * (1 + 0.7 * Math.sin(8 * i));
    const d = f * len,
      dy = width * side * (1 + f * 1.4);
    c.beginPath();
    c.moveTo(d, dy);
    c.lineTo(d + r * (0.1 + (i % 6) * 0.11), dy * 1.05);
    stroke(c, i % 3 ? "#ffad46c0" : "#fff8b8", 1 + (i % 3));
  }
  for (let i = 0; i < 3; i++) {
    const f = (t * 1.6 + i / 3) % 1;
    c.globalAlpha = 1 - f;
    c.beginPath();
    c.ellipse(f * r * 4, 0, r * 0.24, r * (0.58 + 0.42 * f), 0, 0, tau);
    stroke(c, "#ff892d80", 6);
    stroke(c, "#ffefb0", 2);
  }
  c.globalAlpha = 1;
  halo(c, 0, 0, r * 1.6, [
    [0, "white"],
    [0.17, "#fffadf"],
    [0.3, "#ffac30"],
    [0.52, "#ff480066"],
    [1, "#ff470000"],
  ]);
  for (let i = 0; i < 8; i++) {
    const start = t * (i % 2 ? -2 : 1.3) + (i * Math.PI) / 2;
    c.beginPath();
    c.arc(0, 0, r * (i % 2 ? 0.58 : 0.78), start, start + 1.1);
    stroke(c, "#ffb02988", 5);
    stroke(c, "#fff7be", 1.5);
  }
  c.restore();
}

function orb(c, x, y, r, t, anchors) {
  c.save();
  c.translate(x, y);
  const big = anchors.length > 0;
  const accent = big ? "#00dbff" : "#ad54ff";
  for (const [u, v] of anchors) {
    const dx = u - x,
      dy = v - y;
    halo(c, dx, dy, r * 0.67, [
      [0, "#ebffff"],
      [0.2, accent],
      [1, "#4033ff00"],
    ]);
    for (let i = 0; i < 3; i++) bolt(c, dx, dy, 0, 0, r * 0.055, t + i, 1.6);
  }
  halo(c, 0, 0, r * 1.85, [
    [0, "#3027ae"],
    [0.49, "#4820fde0"],
    [0.58, "#2220ff88"],
    [1, "#1600ff00"],
  ]);
  // Keep a saturated shell around the hot core, even in bright rooms.
  c.globalCompositeOperation = "source-over";
  halo(c, 0, 0, r, [
    [0, "#fff"],
    [0.13, "#d5fffe"],
    [0.34, accent],
    [0.68, "#3218bd"],
    [0.87, "#16107f"],
    [0.97, accent],
    [1, "#baffff00"],
  ]);
  c.globalCompositeOperation = "lighter";
  for (let j = 0; j < 6; j++) {
    const phase = (j * tau) / 6 + t * 0.65 + Math.sin(t * 1.6 + j * 2.4) * 0.34;
    c.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (i * tau) / 72;
      const d =
        r *
        (0.96 +
          0.055 * Math.sin(a * 5 + phase * 2) +
          0.025 * Math.cos(a * 13 - t * 4 + j));
      c.lineTo(d * Math.cos(a), d * Math.sin(a));
    }
    stroke(c, accent + "40", 5);
    stroke(c, "#c3ffff9c", 1.3);
    bolt(
      c,
      0,
      0,
      r * 0.94 * Math.cos(phase),
      r * 0.94 * Math.sin(phase),
      r * 0.065,
      t + j,
      0.9,
    );
    c.beginPath();
    c.ellipse(
      0,
      0,
      r * 1.13,
      r * (0.36 + 0.24 * Math.sin(t + j)),
      phase,
      0,
      Math.PI * 1.4,
    );
    stroke(c, accent + "80", 1.8);
  }
  for (let i = 1; i <= 68; i++) {
    const f = (i * 0.618 + t * 0.47) % 1,
      a = i * 2.4 + t + f;
    const d = r * (1.6 - f * 0.65);
    c.beginPath();
    c.arc(Math.cos(a) * d, Math.sin(a) * d, Math.max(0.4, (i % 4) * f), 0, tau);
    c.fillStyle = i % 3 ? accent : "#eaffff";
    c.fill();
  }
  c.restore();
}

export function effects(canvas, scene, now) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const c = canvas.getContext("2d");
  c.clearRect(0, 0, w, h);
  if (!scene || !w || !h) return;
  const { hands, aspect, gesture } = scene;
  const pt = (p) => project(p, aspect, w, h);
  const anchors = hands.map((hand) => pt(palm(hand)));
  const [x, y] = anchors[0];
  const hand = hands[0];
  const [a, b] = pt(hand[0]),
    [m, n] = pt(hand[9]);
  const r = clamp(Math.hypot(m - a, n - b), 35, Math.min(w, h) * 0.23);
  const len = Math.hypot(w, h),
    t = now / 1000;
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  c.lineJoin = "round";
  if (hands.length === 2) {
    const ball = ballGeometry(...anchors, w, h);
    orb(c, ball.x, ball.y, ball.radius, t, anchors);
  } else if (gesture === "Palm") {
    beam(c, x, y, Math.atan2(y - b, x - a), r, len, t);
  } else if (gesture === "Fist") {
    orb(c, x, y, r * 0.84, t, []);
  } else if (gesture === "Point") {
    const [u, v] = pt(hand[8]),
      [p, q] = pt(hand[6]);
    const theta = Math.atan2(v - q, u - p);
    halo(c, u, v, 54, [
      [0, "white"],
      [0.16, "#00bfff"],
      [1, "#00bfff00"],
    ]);
    for (let i = -1; i <= 1; i++) {
      const angle = theta + i * 0.16;
      bolt(
        c,
        u,
        v,
        u + len * Math.cos(angle),
        v + len * Math.sin(angle),
        18,
        t + i,
        i ? 1 : 3,
      );
    }
  }
}
