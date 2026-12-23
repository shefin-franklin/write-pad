import express from "express";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { createHash } from "node:crypto";

export function valid(board) {
  return (
    typeof board?.id === "string" &&
    /^[a-f0-9-]{36}$/.test(board.id) &&
    typeof board.name === "string" &&
    board.name.length <= 120 &&
    Array.isArray(board.strokes) &&
    board.strokes.length <= 10000 &&
    board.strokes.every(
      (s) =>
        typeof s?.color === "string" &&
        /^#[a-f0-9]{6}$/i.test(s.color) &&
        Number.isFinite(s.size) &&
        s.size > 0 &&
        s.size <= 60 &&
        Array.isArray(s.points) &&
        s.points.length &&
        s.points.every(
          (p) =>
            Array.isArray(p) &&
            p.length === 2 &&
            p.every((x) => Number.isFinite(x) && Math.abs(x) <= 10000),
        ),
    )
  );
}
export function app(collection) {
  const server = express();
  server.disable("x-powered-by");
  if (process.env.RENDER) server.set("trust proxy", 1);
  server.use(
    cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:3000" }),
  );
  server.get("/api/health", (_, res) =>
    res.json({ ok: true, cloud: !!collection }),
  );
  server.use(
    "/api/boards",
    rateLimit({ windowMs: 60000, limit: 45 }),
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (!collection) return res.sendStatus(503);
      const token = /^Bearer ([a-f0-9]{64})$/.exec(
        req.get("authorization") || "",
      );
      if (!token) return res.sendStatus(401);
      res.locals.owner = createHash("sha256").update(token[1]).digest("hex");
      next();
    },
  );
  server.put(
    "/api/boards",
    express.json({ limit: "2mb" }),
    async (req, res) => {
      if (!valid(req.body)) return res.sendStatus(400);
      const { id, name, strokes } = req.body;
      const owner = res.locals.owner;
      const doc = {
        id,
        name,
        strokes: strokes.map(({ size, color, points }) => ({
          size,
          color,
          points,
        })),
      };
      await collection.updateOne(
        { owner, id },
        { $set: { doc, updated: new Date() } },
        { upsert: true },
      );
      res.json({ ok: true });
    },
  );
  server.get("/api/boards", async (_, res) => {
    const list = await collection
      .find({ owner: res.locals.owner }, { projection: { doc: 1 } })
      .sort({ updated: -1 })
      .limit(20)
      .toArray();
    res.json(list.map((entry) => entry.doc));
  });
  server.use((err, req, res, next) => res.sendStatus(err.status || 500));
  return server;
}
