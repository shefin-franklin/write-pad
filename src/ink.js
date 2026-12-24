// Work in board pixels so the same motion has the same effect at every zoom.
export const smoothing = { Light: 0.65, Balanced: 1, Strong: 1.55 };
export const releaseDelay = 85;
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function startInk(point, time, level) {
  return {
    point,
    raw: point,
    time,
    strength: smoothing[level] ?? smoothing.Balanced,
    confirmed: false,
    jumpLimit: null,
    lifted: null,
  };
}

// A near-immediate return to the same spot is usually a classification glitch.
// A distinct new letter must not be joined to the end of the last stroke.
export function canResume(ink, point, now) {
  return (
    ink.confirmed &&
    now - ink.lifted < releaseDelay &&
    distance(point, ink.raw) < 36
  );
}

// Returns "hold" for a suspect sample, "end" when tracking has jumped away,
// or "draw" once the pinch has persisted for two consecutive usable samples.
export function sampleInk(ink, raw, now) {
  const elapsed = now - ink.time;
  if (elapsed > 450) return "end";
  const jump = distance(raw, ink.raw);
  const limit = ink.jumpLimit ?? Math.min(380, 86 + elapsed * 2.7);
  if (jump > limit) {
    if (ink.jumpLimit !== null) return "end";
    ink.jumpLimit = limit;
    return "hold";
  }
  ink.jumpLimit = null;
  ink.confirmed = true;
  ink.raw = raw;
  ink.time = now;

  // A soft dead zone absorbs small tremors. Filter each axis independently
  // so moving quickly across a line doesn't amplify vertical jitter.
  const dt = Math.max(12, Math.min(elapsed, 75));
  ink.point = ink.point.map((value, i) => {
    const delta = raw[i] - value;
    const travel = Math.max(0, Math.abs(delta) - ink.strength * 1.8);
    const speed = travel / dt;
    const tau =
      5 + (90 * ink.strength) / (1 + (speed / (0.21 * ink.strength)) ** 2);
    const weight = 1 - Math.exp(-dt / tau);
    return value + Math.sign(delta) * travel * weight;
  });
  return "draw";
}
