import React, { useEffect, useRef, useState } from "react";
import { Shield } from "lucide-react";
import { bodyTracker } from "./camera.js";
import { bodyFrame, drawArmor, previewFrame } from "./armorDrawing.js";

export function SuitPreview() {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    const ctx = el.getContext("2d");
    const resize = new ResizeObserver(() => {
      el.width = el.clientWidth * 2;
      el.height = el.clientHeight * 2;
      drawArmor(ctx, previewFrame(el.width, el.height), 0);
    });
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  return <canvas aria-hidden="true" className="suitPreview" ref={ref} />;
}

export function ArmorLayer({ video, tint }) {
  const [status, setStatus] = useState("Loading armor…");
  const ref = useRef();
  useEffect(() => {
    const canvas = ref.current;
    const c = canvas.getContext("2d");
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
      lastPaint = now;
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (frame && now - updated >= 500) {
        frame = null;
        waitForBody();
      }
      if (!frame) {
        if (visible) c.clearRect(0, 0, canvas.width, canvas.height);
        visible = false;
        return;
      }
      if (!visible) {
        waiting = false;
        visible = true;
        started = now;
        setStatus("Suit active");
      }
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      c.clearRect(0, 0, w, h);
      c.save();
      // An energized scan travels up the body as the armor engages.
      const progress = Math.min(1, (now - started) / 530);
      const y = h * (1 - progress);
      c.beginPath();
      c.rect(0, y, w, h);
      c.clip();
      drawArmor(c, frame, now);
      if (progress < 1) {
        const glow = c.createLinearGradient(0, y, 0, y + 42);
        glow.addColorStop(0, "#65fbff99");
        glow.addColorStop(1, "#65fbff00");
        c.fillStyle = glow;
        c.fillRect(0, y, w, 42);
      }
      c.restore();
    }
    raf = requestAnimationFrame(paint);
    return () => {
      stop();
      cancelAnimationFrame(raf);
      c.clearRect(0, 0, canvas.width, canvas.height);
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
      <span className="suitStatus" role="status">
        <Shield size={16} />
        {status}
      </span>
    </>
  );
}
