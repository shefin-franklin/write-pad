import express from "express";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { createHash } from "node:crypto";

import { valid } from "../src/validation.js";
export { valid };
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
  server.delete("/api/boards/:id", async (req, res) => {
    if (!/^[a-f0-9-]{36}$/.test(req.params.id)) return res.sendStatus(400);
    const result = await collection.deleteOne({
      owner: res.locals.owner,
      id: req.params.id,
    });
    res.sendStatus(result.deletedCount ? 204 : 404);
  });
  server.get("/api/boards", async (req, res) => {
    const paged = req.query.page !== undefined;
    const page = Number(req.query.page ?? 0);
    if (!Number.isSafeInteger(page) || page < 0 || page > 1000000)
      return res.sendStatus(400);
    const list = await collection
      .find({ owner: res.locals.owner }, { projection: { doc: 1 } })
      .sort({ updated: -1, _id: -1 })
      .skip(page * 4)
      .limit(paged ? 5 : 20)
      .toArray();
    const boards = list.map((entry) => entry.doc);
    if (paged)
      return res.json({ boards: boards.slice(0, 4), more: boards.length > 4 });
    res.json(boards);
  });
  server.use((err, req, res, next) => res.sendStatus(err.status || 500));
  return server;
}
