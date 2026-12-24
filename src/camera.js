const scripts = new Map();
function load(name) {
  if (window[name]) return Promise.resolve();
  if (!scripts.has(name)) {
    const path = name.toLowerCase();
    scripts.set(
      name,
      new Promise((resolve, reject) => {
        const tag = document.createElement("script");
        tag.src = `/${path}/${path}.js`;
        tag.onload = resolve;
        tag.onerror = () => {
          scripts.delete(name);
          reject(Error("Tracker unavailable"));
        };
        document.head.append(tag);
      }),
    );
  }
  return scripts.get(name);
}

// The two MediaPipe packages use the same global WebAssembly factory names.
// Serialize initialization, including across rapid camera restarts.
let loading = Promise.resolve();
function initialize(tracker) {
  const ready = loading.then(() => tracker.initialize?.());
  loading = ready.catch(() => {});
  return ready;
}

export function pose(points, aspect, previous) {
  const dist = (i, j) =>
    Math.hypot((points[i].x - points[j].x) * aspect, points[i].y - points[j].y);
  const span = dist(0, 9);
  const extended = (i) => dist(i, 0) > dist(i - 2, 0) * 1.15;
  const others = [12, 16, 20].filter(extended).length;
  const pinch = dist(4, 8) < span * (previous === "Pinch" ? 0.46 : 0.31);
  // A curled index can still pinch beyond the knuckles.
  if (!others && !extended(8)) {
    return pinch && dist(8, 0) > span * 1.2 ? "Pinch" : "Fist";
  }
  if (pinch) return "Pinch";
  if (extended(8) && others === 3) return "Palm";
  if (extended(8) && !others) return "Point";
  return "Aim";
}

export function camera(video, onFrame, status, handLimit = () => 1) {
  let stream,
    tracker,
    raf,
    stop = false,
    limit,
    sending = false,
    lastTime = -1;
  function closeTracker() {
    const active = tracker;
    tracker = null;
    active?.close();
  }
  function cleanup() {
    stop = true;
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });

    if (video.srcObject === stream) video.srcObject = null;
    stream = undefined;
    if (!sending) closeTracker();
  }
  function fail(err) {
    if (stop) return;
    cleanup();
    status(
      err.name === "NotAllowedError"
        ? "Camera access denied. Allow access and retry."
        : err.name === "NotFoundError"
          ? "No webcam found. Connect one and retry."
          : "Camera or tracking unavailable. Use HTTPS and a WebGL browser.",
    );
  }
  async function tick() {
    if (stop) return;
    try {
      if (video.readyState >= 2 && lastTime !== video.currentTime) {
        lastTime = video.currentTime;
        const nextLimit = handLimit();
        if (limit !== nextLimit) {
          limit = nextLimit;
          tracker.setOptions({ maxNumHands: limit });
        }
        sending = true;
        try {
          await tracker.send({ image: video });
        } finally {
          sending = false;
          if (stop) closeTracker();
        }
      }
      if (!stop) raf = requestAnimationFrame(tick);
    } catch (err) {
      fail(err);
    }
  }
  async function start() {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 960 },
        height: { ideal: 540 },
        facingMode: "user",
      },
      audio: false,
    });
    if (stop) return cleanup();
    stream.getVideoTracks()[0].onended = () => fail(Error());
    video.srcObject = stream;
    await Promise.all([video.play(), load("Hands")]);
    if (stop) return;
    tracker = new window.Hands({ locateFile: (file) => "/hands/" + file });
    limit = handLimit();
    tracker.setOptions({
      maxNumHands: limit,
      modelComplexity: 1,
      minDetectionConfidence: 0.65,
      minTrackingConfidence: 0.6,
    });
    tracker.onResults((r) => {
      if (
        stop ||
        limit !== handLimit() ||
        !video.videoWidth ||
        !video.videoHeight
      )
        return;
      const hands = (r.multiHandLandmarks ?? []).filter(
        (hand) =>
          hand.length === 21 &&
          hand.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
      );
      onFrame(hands, video.videoWidth / video.videoHeight);
    });
    sending = true;
    try {
      await initialize(tracker);
    } finally {
      sending = false;
      if (stop) closeTracker();
    }
    if (!stop) tick();
  }
  start().catch(fail);
  return cleanup;
}

// The video is owned by camera(). Turning off armor must leave Hands running.
export function bodyTracker(video, onBody, onFailure) {
  let tracker,
    frame,
    busy = false,
    stopped = false,
    previous = -1,
    last = 0;
  function close() {
    const current = tracker;
    tracker = null;
    current?.close();
  }
  function stop() {
    stopped = true;
    cancelAnimationFrame(frame);
    if (!busy) close();
  }
  function fail() {
    if (stopped) return;
    stop();
    onFailure();
  }
  async function tick(now) {
    if (stopped) return;
    if (
      video.readyState >= 2 &&
      previous !== video.currentTime &&
      now - last >= 65
    ) {
      previous = video.currentTime;
      last = now;
      busy = true;
      try {
        await tracker.send({ image: video });
      } catch {
        fail();
      } finally {
        busy = false;
        if (stopped) close();
      }
    }
    if (!stopped) frame = requestAnimationFrame(tick);
  }
  async function start() {
    await load("Pose");
    if (stopped) return;
    tracker = new window.Pose({ locateFile: (file) => "/pose/" + file });
    tracker.setOptions({
      modelComplexity: 0,
      smoothLandmarks: true,
      enableSegmentation: false,
      minDetectionConfidence: 0.55,
      minTrackingConfidence: 0.55,
    });
    tracker.onResults(({ poseLandmarks }) => {
      if (!stopped && video.videoWidth && video.videoHeight)
        onBody(poseLandmarks, video.videoWidth / video.videoHeight);
    });
    busy = true;
    try {
      await initialize(tracker);
    } finally {
      busy = false;
      if (stopped) close();
    }
    if (!stopped) frame = requestAnimationFrame(tick);
  }
  start().catch(fail);
  return stop;
}
