import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  CameraOff,
  Shield,
  PenLine,
  Lasso,
  Eraser,
  Copy,
  Trash2,
  Undo2,
  Redo2,
  Download,
  FolderOpen,
  Eye,
  EyeOff,
  Minus,
  Square,
  Circle,
  Zap,
  X,
  ChevronLeft,
  ChevronRight,
  Palette,
  Check,
} from "lucide-react";
import {
  W,
  H,
  colors,
  shape,
  constrain,
  lassoSelection,
  duplicateSelection,
  touches,
  bounds,
  move,
  render,
  drawSegment,
  download,
} from "./board";
import { fresh, library } from "./storage";
import Gallery from "./Gallery";
import { ArmorLayer, SuitPreview } from "./Armor";
import { camera, pose } from "./camera";
import { effects, project } from "./effects";
import { trackEffects, pointerPosition, holdStroke } from "./tracking";
import { smoothing, startInk, sampleInk, releaseDelay, canResume } from "./ink";
import "./studio.css";

const tools = {
  Pen: PenLine,
  Line: Minus,
  Box: Square,
  Oval: Circle,
  Lasso,
  Eraser,
};
const tips = {
  Pen: "Pinch and move to write",
  Lasso: "Circle strokes, then pinch or close your fist to move",
  Eraser: "Pinch over strokes to erase",
};
const sizes = [3, 7, 14, 26];
export default function Studio({ initial, exit }) {
  const [tint, setTint] = useState(0);
  const [level, setLevel] = useState(() => {
    try {
      const saved = localStorage.getItem("writepad-smoothing");
      if (Object.hasOwn(smoothing, saved)) return saved;
    } catch {
      /* Drawing also works when browser storage is disabled. */
    }
    return "Balanced";
  });
  const [visorOpen, setVisorOpen] = useState(false);
  const [suit, setSuit] = useState(initial === "suit");
  const [ready, setReady] = useState(false);
  const [fx, setFx] = useState(initial === "fx" || initial === "suit"),
    [dialog, setDialog] = useState(initial === "boards" ? "boards" : "");
  const [store] = useState(library);
  const [boards, setBoards] = useState(store.boards),
    [tool, setTool] = useState("Pen"),
    [color, setColor] = useState(colors[0]),
    [size, setSize] = useState(7);
  const [selected, select] = useState([]),
    [message, notify] = useState(""),
    [cam, setCam] = useState(false),
    [tracking, setTracking] = useState(""),
    [preview, setPreview] = useState(true),
    [saveError, setSaveError] = useState("");
  const canvas = useRef(),
    video = useRef(),
    overlay = useRef(),
    cursor = useRef(),
    frame = useRef(),
    action = useRef(),
    histories = useRef(new Map());
  const board = boards[0],
    strokes = board.strokes;
  // Camera callbacks may finish multiple letters before React paints.
  // Keep the undo base and the next append in sync across batched updates.
  const latestStrokes = useRef(strokes);
  latestStrokes.current = strokes;
  const historiesById = histories.current;
  if (!historiesById.has(board.id)) {
    if (historiesById.size >= 10)
      historiesById.delete(historiesById.keys().next().value);
    historiesById.set(board.id, { undo: [], redo: [] });
  }
  const { undo, redo } = historiesById.get(board.id);
  const modal = (name) => {
    if (action.current?.stroke) end();
    else if (action.current) cancel();
    setDialog(name);
  };
  useEffect(() => {
    setSaveError(store.save(boards));
  }, [boards, store]);
  useEffect(() => {
    const warn = (e) => {
      if (saveError) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saveError]);
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => notify(""), 3500);
      return () => clearTimeout(id);
    }
  }, [message]);
  useEffect(() => {
    const pending = action.current?.stroke;
    render(canvas.current, pending ? [...strokes, pending] : strokes, selected);
  }, [strokes, selected, fx]);
  function replace(next) {
    latestStrokes.current = next;
    setBoards([{ ...board, strokes: next }, ...boards.slice(1)]);
  }
  function commit(next, selection = []) {
    if (next !== latestStrokes.current) {
      undo.push(latestStrokes.current);
      if (undo.length > 60) undo.shift();
      redo.length = 0;
      replace(next);
    }
    select(selection);
  }
  function travel(from, to) {
    if (!from.length) return;
    to.push(latestStrokes.current);
    replace(from.pop());
    select([]);
  }
  function open(item) {
    setTool("Pen");
    setBoards([item, ...boards.filter((b) => b.id !== item.id)]);
    modal("");
    select([]);
    setFx(false);
  }
  function duplicate() {
    if (!selected.length) return;
    const copy = duplicateSelection(selected);
    commit([...strokes, ...copy], copy);
  }
  function remove(id) {
    historiesById.delete(id);
    const remaining = boards.filter((b) => b.id !== id);
    if (board.id === id) select([]);
    setBoards(remaining.length ? remaining : [fresh()]);
  }
  function applyStyle(nextColor, nextSize) {
    if (!selected.length) return;
    if (
      selected.every(
        (s) =>
          s.color === (nextColor ?? s.color) && s.size === (nextSize ?? s.size),
      )
    )
      return;
    const changed = [];
    const next = strokes.map((s) => {
      if (!selected.includes(s)) return s;
      const updated = {
        ...s,
        color: nextColor ?? s.color,
        size: nextSize ?? s.size,
      };
      changed.push(updated);
      return updated;
    });
    commit(next, changed);
  }
  function begin(p, owner = "air", now) {
    if (fx || dialog || action.current) return;
    p = constrain(p);
    const [x, y] = p;
    const [l, t, w, h] = bounds(selected);
    const moving =
      selected.length &&
      tool === "Lasso" &&
      x >= l &&
      x <= l + w &&
      y >= t &&
      y <= t + h;
    action.current = {
      start: p,
      ink: owner === "air" && tool === "Pen" ? startInk(p, now, level) : null,
      owner,
      last: p,
      path: [p],
      kind: moving ? "Move" : tool,
      next: strokes,
    };
    if (!action.current.ink) drag(p);
  }
  function drag(p) {
    const a = action.current;
    if (!a) return;
    if (a.kind !== "Move") p = constrain(p);
    const [x, y] = p;
    if (a.kind === "Pen") {
      // Only paint the new segment during writing. Redraw the full board
      // once on commit so larger drawings don't slow down pen tracking.
      const last = a.path.at(-1);
      const moved = Math.hypot(last[0] - x, last[1] - y) > (a.ink ? 1.7 : 1);
      if (!moved && a.stroke) return;
      if (moved) a.path.push(p);
      a.stroke ??= { color, size, points: a.path };
      drawSegment(canvas.current, a.stroke, last, moved ? p : last);
      return;
    }
    if (a.kind === "Move") {
      a.selection = move(selected, x - a.start[0], y - a.start[1]);
      const moved = new Map(selected.map((s, i) => [s, a.selection[i]]));
      a.next =
        a.selection === selected
          ? strokes
          : strokes.map((s) => moved.get(s) ?? s);
    } else if (a.kind === "Eraser") {
      const kept = a.next.filter((s) => !touches(s, a.last, p));
      a.last = p;
      if (kept.length === a.next.length) return;
      a.next = kept;
    } else {
      const last = a.path.at(-1);
      if (Math.hypot(last[0] - x, last[1] - y) > 1) a.path.push(p);
      if (a.kind === "Lasso")
        return render(canvas.current, strokes, [], a.path);
      const points = shape(a.kind, a.start, p);
      a.next = [...strokes, { color, size, points }];
    }
    render(canvas.current, a.next, a.selection);
  }
  function end() {
    const a = action.current;
    if (!a) return;
    action.current = null;
    clearTimeout(a.releaseTimer);
    if (a.owner === "air") air.current.down = false;
    if (a.kind === "Pen") {
      if (a.stroke) commit([...latestStrokes.current, a.stroke]);
      return;
    }
    if (a.kind === "Lasso") {
      select(lassoSelection(strokes, a.path));
    } else if (
      ["Box", "Oval", "Line"].includes(a.kind) &&
      a.path.length === 1
    ) {
      render(canvas.current, strokes, selected);
    } else commit(a.next, a.selection);
  }
  function cancel() {
    clearTimeout(action.current?.releaseTimer);
    action.current = null;
    air.current.down = false;
    render(canvas.current, strokes, selected);
  }
  function coords(x, y) {
    const rect = canvas.current.getBoundingClientRect();
    return [
      ((x - rect.left) * W) / rect.width,
      ((y - rect.top) * H) / rect.height,
    ];
  }
  function pointer(e) {
    return coords(e.clientX, e.clientY);
  }
  useEffect(() => {
    function key(e) {
      if (e.key === "Escape") {
        if (dialog) modal("");
        else if (action.current) cancel();
        else select([]);
        return;
      }
      if (fx || dialog || action.current) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? travel(redo, undo) : travel(undo, redo);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        travel(redo, undo);
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "d" &&
        selected.length
      ) {
        e.preventDefault();
        duplicate();
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "a" &&
        strokes.length
      ) {
        e.preventDefault();
        setTool("Lasso");
        select(strokes);
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selected.length)
        commit(strokes.filter((s) => !selected.includes(s)));
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  // Persist the hover timer across React updates without restarting the tracker.
  const air = useRef({});
  const scene = useRef(null);
  const fxEnabled = useRef(fx);
  fxEnabled.current = fx;

  // Paint at display speed, independently of MediaPipe's inference rate.
  useEffect(() => {
    if (!cam || !fx) return;
    const layer = overlay.current;
    let raf,
      painted = false;
    function paint(now) {
      const current = scene.current;
      const active = current && now - current.seen < 450;
      if (active || painted) effects(layer, active ? current : null, now);
      painted = active;
      raf = requestAnimationFrame(paint);
    }
    raf = requestAnimationFrame(paint);
    return () => {
      cancelAnimationFrame(raf);
      scene.current = null;
      layer.getContext("2d").clearRect(0, 0, layer.width, layer.height);
    };
  }, [cam, fx]);

  frame.current = (hands, aspect) => {
    const now = performance.now();
    const dot = cursor.current;
    if (!dot) return;
    air.current.btn?.classList.remove("aimed");
    if (action.current && action.current.owner !== "air") {
      dot.hidden = true;
      air.current = {};
      return;
    }
    const hand = hands[0];
    if (fx) {
      scene.current = trackEffects(scene.current, hands, aspect, now);
      const mode = scene.current?.gesture;
      setTracking(mode || "Show your hands");
      // Both hands control the ball. Avoid accidental toolbar activation.
      if (
        !hand ||
        mode === "Energy ball" ||
        mode === "Palm" ||
        mode === "Fist"
      ) {
        dot.hidden = true;
        air.current = {};
        return;
      }
    }
    const state = air.current;
    if (!hand) {
      dot.hidden = true;
      state.missingSince ??= now;
      if (holdStroke(state, now)) return;
      if (state.down) end();
      air.current = {};
      setTracking("Show one hand");
      return;
    }
    if (state.seen && now - state.seen > 450) {
      if (state.down) end();
      air.current = {};
      dot.hidden = true;
      return;
    }
    if (state.missingSince != null && state.down && !holdStroke(state, now)) {
      end();
      state.pressed = true;
    }
    state.missingSince = null;
    state.seen = now;
    const gesture = pose(hand, aspect, state.gesture);
    if (!fx) setTracking(gesture);
    const w = window.innerWidth,
      h = window.innerHeight;
    let [x, y] = fx
      ? project(hand[8], aspect, w, h)
      : [
          (0.5 + (0.5 - hand[8].x) * 1.35) * w,
          (0.5 + (hand[8].y - 0.5) * 1.35) * h,
        ];
    // Track the knuckle while gripping so folding the index finger does
    // not pull a selection away from the point where it was grabbed.
    if (!fx && gesture === "Fist" && tool === "Lasso" && selected.length) {
      const palmX = (0.5 + (0.5 - hand[9].x) * 1.35) * w;
      const palmY = (0.5 + (hand[9].y - 0.5) * 1.35) * h;
      state.grip ??= [(state.x ?? x) - palmX, (state.y ?? y) - palmY];
      x = palmX + state.grip[0];
      y = palmY + state.grip[1];
    } else {
      state.grip = null;
    }
    const writing =
      !fx &&
      !dialog &&
      tool === "Pen" &&
      gesture === "Pinch" &&
      (state.down || document.elementFromPoint(x, y) === canvas.current);
    if (writing) {
      // The contact point between the fingers is less sensitive to a single
      // fingertip moving as the pinch closes. Don't blend in prior hover motion.
      x += (hand[8].x - hand[4].x) * 1.35 * w * 0.35;
      y += (hand[4].y - hand[8].y) * 1.35 * h * 0.35;
    }
    Object.assign(state, pointerPosition(writing ? {} : state, x, y, w, h));
    const target = document.elementFromPoint(state.x, state.y);
    const aiming =
      gesture === "Point" || gesture === "Pinch" || gesture === "Aim";
    if (
      state.blocked &&
      (!target?.closest("button") ||
        Math.hypot(state.x - state.blocked.x, state.y - state.blocked.y) > 38)
    )
      state.blocked = null;
    const btn =
      aiming && !state.blocked ? target?.closest("button:enabled") : null;
    const pressed =
      gesture === "Pinch" ||
      (gesture === "Fist" && tool === "Lasso" && selected.length > 0);
    const p = fx ? null : coords(state.x, state.y);
    let progress = 0;
    const active = action.current;
    if (active?.ink && pressed && active.ink.lifted !== null) {
      clearTimeout(active.releaseTimer);
      if (!canResume(active.ink, p, now)) {
        end();
        state.pressed = false;
      } else active.ink.lifted = null;
    }
    if (state.down && active?.ink) {
      const ink = active.ink;
      if (!pressed) {
        // Never draw from an open hand. Pause in place for a single
        // uncertain frame, then lift even if camera updates stop.
        if (ink.lifted !== null || !ink.confirmed) end();
        else {
          ink.lifted = now;
          active.releaseTimer = setTimeout(() => {
            if (action.current === active) end();
          }, releaseDelay);
        }
      } else {
        const result = sampleInk(ink, p, now);
        if (result === "end") end();
        if (result === "draw") drag(ink.point);
        const rect = canvas.current.getBoundingClientRect();
        const [penX, penY] = constrain(ink.point);
        state.x = rect.left + (penX * rect.width) / W;
        state.y = rect.top + (penY * rect.height) / H;
        if (
          result === "draw" &&
          (penX !== ink.point[0] || penY !== ink.point[1])
        )
          end();
      }
    } else if (state.down) {
      if (pressed && p) drag(p);
      else {
        end();
        state.down = false;
      }
    } else if (btn) {
      btn.classList.add("aimed");
      if (state.btn !== btn) {
        state.btn = btn;
        state.enter = now;
        state.fired = false;
      }
      progress = Math.min(1, (now - state.enter) / 950);
      if (
        !state.fired &&
        (progress === 1 || (gesture === "Pinch" && state.gesture !== "Pinch"))
      ) {
        state.fired = true;
        state.blocked = { x: state.x, y: state.y };
        btn.classList.remove("aimed");
        btn.click();
      }
    } else {
      state.btn = null;
      if (
        !fx &&
        pressed &&
        !state.pressed &&
        !state.blocked &&
        target === canvas.current
      ) {
        begin(p, "air", now);
        state.down = action.current?.owner === "air";
      }
    }
    Object.assign(state, { gesture, pressed });
    dot.hidden = false;
    dot.style.cssText =
      "left:" +
      state.x +
      "px;top:" +
      state.y +
      "px;--fill:" +
      progress * 360 +
      "deg";
    dot.classList.toggle("pressed", !!pressed);
    dot.classList.toggle("inking", Boolean(action.current?.ink));
    dot.style.setProperty("--pen-color", color);
  };
  useEffect(() => {
    if (!cam) return;
    setTracking("Starting…");
    let timeout,
      first = true;
    const stop = camera(
      video.current,
      (h, a) => {
        if (first) {
          first = false;
          setReady(true);
        }
        frame.current(h, a);
        // Keep the watchdog armed even if the last result was a missed frame.
        if (h.length) {
          clearTimeout(timeout);
          timeout = setTimeout(() => frame.current([], a), 500);
        }
      },
      (error) => {
        air.current.seen = 0;
        frame.current([]);
        notify(error);
        setCam(false);
      },
      () => (fxEnabled.current ? 2 : 1),
    );
    return () => {
      clearTimeout(timeout);
      clearTimeout(action.current?.releaseTimer);
      air.current.btn?.classList.remove("aimed");
      stop();
      setReady(false);
      air.current = {};
    };
  }, [cam]);
  function button(label, Icon, click, active = false, disabled = false) {
    return (
      <button
        key={label}
        title={label}
        aria-label={label}
        disabled={disabled}
        className={"tool " + (active ? "active" : "")}
        onClick={click}
      >
        <Icon size={21} />
        <small>{label}</small>
        {label === "Palette" && (
          <i className="ink" style={{ background: color }} />
        )}
      </button>
    );
  }
  const title = fx ? (suit ? "Iron Man" : "Power FX") : board.name;
  return (
    <div className={"studio " + (fx ? "fx" : "")}>
      <video ref={video} muted playsInline hidden={!cam || (!fx && !preview)} />
      {fx && cam && suit && ready && (
        <ArmorLayer video={video} tint={tint} visorOpen={visorOpen} />
      )}
      <canvas
        className="energy"
        style={{ filter: tint ? "hue-rotate(" + tint + "deg)" : "none" }}
        ref={overlay}
        hidden={!fx || !cam}
      />
      <div className="studioTop" inert={!!dialog}>
        {button("Home", ArrowLeft, () => (saveError ? modal("leave") : exit()))}
        <strong title={title}>{title}</strong>
        {!fx && (
          <span className="save">{saveError || "Autosaved locally"}</span>
        )}
        <div className="spacer" />
        {fx && (
          <button
            className={"tool " + (suit ? "active" : "")}
            aria-pressed={suit}
            aria-label="Suit"
            title="Toggle Iron Man"
            onClick={() => setSuit(!suit)}
          >
            <Shield size={21} />
            <small>Suit</small>
          </button>
        )}
        {fx && suit && cam && (
          <button
            className={"tool " + (visorOpen ? "active" : "")}
            aria-pressed={visorOpen}
            aria-label="Visor"
            title={visorOpen ? "Close faceplate" : "Open faceplate"}
            onClick={() => setVisorOpen(!visorOpen)}
          >
            {visorOpen ? <Eye size={21} /> : <EyeOff size={21} />}
            <small>Visor</small>
          </button>
        )}
        {fx &&
          button("Color", Palette, () => {
            setTint((tint + 90) % 360);
            notify(
              tint === 270
                ? "Original colors"
                : "Color variation " + (1 + tint / 90),
            );
          })}
        {cam &&
          !fx &&
          button(
            preview ? "Hide view" : "Show view",
            preview ? EyeOff : Eye,
            () => setPreview(!preview),
          )}
        {button(fx ? "Canvas" : "Power FX", fx ? PenLine : Zap, () => {
          end();
          air.current.btn?.classList.remove("aimed");
          air.current = {
            blocked: { x: air.current.x, y: air.current.y },
            pressed: true,
          };
          setTracking("Detecting…");
          setFx(!fx);
        })}
        {!fx && button("Boards", FolderOpen, () => modal("boards"))}
        {!fx && button("PNG", Download, () => download(strokes, board.name))}
        <button
          className={"pill " + (cam ? "black" : "orange")}
          onClick={() => {
            end();
            setCam(!cam);
          }}
        >
          {cam ? <CameraOff size={19} /> : <Camera size={19} />}
          {cam ? "Stop camera" : "Enable camera"}
        </button>
      </div>
      <div className="workspace" hidden={fx} inert={!!dialog}>
        <aside>
          {Object.entries(tools).map(([name, Icon]) =>
            button(
              name,
              Icon,
              () => {
                setTool(name);
                select([]);
              },
              tool === name,
            ),
          )}
          {button("Palette", Palette, () => modal("palette"))}
        </aside>
        <div className="sheet">
          <canvas
            width={W}
            height={H}
            ref={canvas}
            aria-label="Drawing canvas"
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0 || action.current) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              begin(pointer(e), e.pointerId);
            }}
            onPointerMove={(e) => {
              if (action.current?.owner === e.pointerId) drag(pointer(e));
            }}
            onPointerUp={(e) => {
              if (action.current?.owner === e.pointerId) {
                drag(pointer(e));
                end();
              }
            }}
            onPointerCancel={(e) => {
              if (action.current?.owner === e.pointerId) cancel();
            }}
            onLostPointerCapture={(e) => {
              if (action.current?.owner === e.pointerId) cancel();
            }}
          />
        </div>
        <aside>
          {button("Undo", Undo2, () => travel(undo, redo), false, !undo.length)}
          {button("Redo", Redo2, () => travel(redo, undo), false, !redo.length)}
          {button("Copy", Copy, duplicate, false, !selected.length)}
          {button(
            "Delete",
            Trash2,
            () => commit(strokes.filter((s) => !selected.includes(s))),
            false,
            !selected.length,
          )}
          {button("Clear", X, () => modal("clear"), false, !strokes.length)}
        </aside>
      </div>
      {fx && !cam && (
        <div className="idle">
          {suit ? (
            <>
              <SuitPreview tint={tint} />
              <h2>Iron Man</h2>
              <p>
                Face the camera with both shoulders in view. Point at Visor to
                lift the faceplate.
              </p>
            </>
          ) : (
            <>
              <Zap size={68} />
              <h2>Power FX</h2>
              <p>
                Enable your camera, then hold both hands apart to form an energy
                ball.
              </p>
            </>
          )}
        </div>
      )}
      <div className="hint">
        {cam && <b>{tracking}</b>}
        {fx
          ? tracking === "Energy ball" && cam
            ? "Move both hands to steer · Spread to grow · Bring closer to shrink"
            : "Two hands → energy ball · Palm → beam · Fist → orb · Point → lightning"
          : cam
            ? "Hover for 1s to select · " +
              (tips[tool] || "Pinch and drag to draw")
            : selected.length
              ? selected.length +
                " selected · Drag to move · Palette to restyle"
              : tips[tool] && tool !== "Pen"
                ? tool === "Lasso"
                  ? "Circle or tap strokes to select · Drag to move"
                  : "Drag to erase whole strokes"
                : "Draw with mouse or touch, or enable your camera"}
      </div>
      {saveError && (
        <div className="storageWarning" role="alert">
          {saveError} · Export before leaving
        </div>
      )}
      {dialog && (
        <div className="shade">
          <section
            className="panel"
            role="dialog"
            aria-modal="true"
            aria-label={dialog}
          >
            <button
              className="close"
              aria-label="Close"
              onClick={() => modal("")}
            >
              <X />
            </button>
            {dialog === "boards" && (
              <Gallery
                boards={boards}
                open={open}
                remove={remove}
                error={saveError}
                notify={notify}
                update={(item) =>
                  setBoards(boards.map((b) => (b.id === item.id ? item : b)))
                }
              />
            )}
            {dialog === "leave" && (
              <>
                <h2>Unsaved changes</h2>
                <p>
                  Export your drawing before leaving. Changes that could not be
                  saved will be lost.
                </p>
                <div className="shelf">
                  <button onClick={() => modal("")}>Stay</button>
                  <button onClick={() => download(strokes, board.name)}>
                    Export PNG
                  </button>
                  <button onClick={exit}>Leave anyway</button>
                </div>
              </>
            )}
            {dialog === "palette" && (
              <>
                <h2>{selected.length ? "Style selection" : "Pen settings"}</h2>
                <div className="shelf">
                  {colors.map((c) => (
                    <button
                      className="swatch"
                      key={c}
                      aria-label={c}
                      style={{ background: c }}
                      onClick={() => {
                        setColor(c);
                        applyStyle(c, null);
                      }}
                    >
                      {(selected.length
                        ? selected.every((s) => s.color === c)
                        : c === color) && <Check />}
                    </button>
                  ))}
                </div>
                <div className="shelf">
                  {sizes.map((s) => (
                    <button
                      className={
                        "tool " +
                        ((
                          selected.length
                            ? selected.every((item) => item.size === s)
                            : s === size
                        )
                          ? "active"
                          : "")
                      }
                      key={s}
                      aria-label={s + " px"}
                      onClick={() => {
                        setSize(s);
                        applyStyle(null, s);
                      }}
                    >
                      <i
                        style={{
                          width: s,
                          height: s,
                          background: color,
                          borderRadius: "100%",
                        }}
                      />
                      {s}px
                    </button>
                  ))}
                </div>
                {!selected.length && (
                  <fieldset className="steadiness">
                    <legend>Air pen smoothing</legend>
                    <div>
                      {Object.keys(smoothing).map((value) => (
                        <button
                          key={value}
                          aria-pressed={level === value}
                          onClick={() => {
                            setLevel(value);
                            try {
                              localStorage.setItem("writepad-smoothing", value);
                            } catch {
                              notify("Smoothing changed for this session.");
                            }
                          }}
                        >
                          {value}
                        </button>
                      ))}
                    </div>
                    <p>
                      Light follows quick strokes. Strong steadies shaky lines.
                    </p>
                  </fieldset>
                )}
                <button className="pill black" onClick={() => modal("")}>
                  Done
                </button>
              </>
            )}
            {dialog === "clear" && (
              <>
                <h2>Clear canvas?</h2>
                <div className="shelf">
                  <button className="pill black" onClick={() => modal("")}>
                    Cancel
                  </button>
                  <button
                    className="pill orange"
                    onClick={() => {
                      commit([]);
                      modal("");
                    }}
                  >
                    Clear all
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
      {cam && <div ref={cursor} hidden className="cursor" />}
    </div>
  );
}
