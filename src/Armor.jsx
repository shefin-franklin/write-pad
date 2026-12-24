import React, { useEffect, useRef, useState } from "react";
import { Shield } from "lucide-react";
import { bodyTracker } from "./camera.js";
import { bodyFrame } from "./armorDrawing.js";
import { createRenderer } from "./armorRenderer.js";

export function SuitPreview({ tint = 0 }) {
  return (
    <img
      className="suitPreview"
      alt=""
      src="/iron-man.webp"
      style={{ filter: tint ? "hue-rotate(" + tint + "deg)" : "none" }}
    />
  );
}

export function ArmorLayer({ video, tint, visorOpen }) {
  const [status, setStatus] = useState("Loading armor…");
  const ref = useRef();
  const visor = useRef(visorOpen);
  useEffect(() => {
    visor.current = visorOpen;
  }, [visorOpen]);
  useEffect(() => {
    const canvas = ref.current;
    let renderer;
    try {
      renderer = createRenderer(canvas);
    } catch {
      setStatus("3D suit needs WebGL 2 · Hand effects still available");
      return;
    }
    const onLost = () => {
      stop();
      cancelAnimationFrame(raf);
      setStatus("3D view interrupted · Toggle Suit to retry");
    };
    canvas.addEventListener("webglcontextlost", onLost);
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    let lift = Number(visor.current);
    let frame,
      updated,
      raf,
      lastPaint = 0,
      visible = false,
      waiting = false,
      started;
    function waitForBody() {
      if (!waiting) setStatus("Show your shoulders");
      waiting = true;
    }
    const stop = bodyTracker(
      video.current,
      (points, ratio) => {
        const next = bodyFrame(
          points,
          ratio,
          canvas.clientWidth,
          canvas.clientHeight,
        );
        // A single uncertain shoulder sample shouldn't restart the scan.
        if (!next) {
          if (!frame) waitForBody();
          return;
        }
        frame = next;
        updated = performance.now();
      },
      () => {
        frame = null;
        setStatus("Suit unavailable · Toggle Suit to retry");
      },
    );

    function paint(now) {
      raf = requestAnimationFrame(paint);
      if (now - lastPaint < 30) return;
      const step = reduced ? 1 : Math.min(1, (now - lastPaint) / 430);
      lastPaint = now;
      lift += Math.max(-step, Math.min(step, Number(visor.current) - lift));
      if (frame && now - updated >= 500) {
        frame = null;
        waitForBody();
      }
      if (!frame) {
        if (visible) renderer.clear();
        visible = false;
        return;
      }
      if (!visible) {
        waiting = false;
        visible = true;
        started = now;
        setStatus("Suit active");
      }
      const progress = reduced ? 1 : Math.min(1, (now - started) / 920);
      renderer.draw(frame, now, progress, lift * lift * (3 - 2 * lift));
    }
    raf = requestAnimationFrame(paint);
    return () => {
      stop();
      cancelAnimationFrame(raf);
      canvas.removeEventListener("webglcontextlost", onLost);
      renderer.dispose();
    };
  }, [video]);
  return (
    <>
      <canvas
        className="armor"
        aria-hidden="true"
        ref={ref}
        style={{ filter: tint ? "hue-rotate(" + tint + "deg)" : "none" }}
      />
      {status === "Suit active" && (
        <div aria-hidden="true" className="armorHud">
          <span>{visorOpen ? "VISOR OPEN" : "VISOR LOCKED"}</span>
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      <span className="suitStatus" role="status">
        <Shield size={16} />
        {status}
      </span>
    </>
  );
}
