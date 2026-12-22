import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { config } from "./config.js";
import { getDb } from "./db/index.js";
import { AppError } from "./lib/errors.js";
import { handleMcpMethodNotAllowed, handleMcpPost } from "./mcp/server.js";
import { authRouter } from "./routes/authRoutes.js";
import { cartRouter } from "./routes/cartRoutes.js";
import { catalogRouter } from "./routes/catalogRoutes.js";
import { createChatRouter } from "./routes/chatRoutes.js";
import { orderRouter } from "./routes/orderRoutes.js";
import type { InteractionRunner } from "./agent/genie.js";

export interface CreateAppOptions {
  customInteractionRunner?: InteractionRunner;
}

export function createApp(options?: CreateAppOptions) {
  const app = express();

  app.use(
    cors({
      origin: true,
      credentials: true,
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "Mcp-Session-Id",
        "Last-Event-ID",
        "Accept",
      ],
      exposedHeaders: ["Mcp-Session-Id"],
    }),
  );

  app.use(express.json({ limit: "2mb" }));

  // Health endpoint
  app.get("/api/health", (_req, res) => {
    const db = getDb();
    const restaurants = (db.prepare(`SELECT COUNT(*) AS c FROM restaurants`).get() as { c: number }).c;
    const dishes = (db.prepare(`SELECT COUNT(*) AS c FROM dishes`).get() as { c: number }).c;
    const flagged = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM guardrail_audit_logs WHERE source = 'INGEST' AND code = 'INJECTION_FLAGGED'`,
        )
        .get() as { c: number }
    ).c;

    res.json({
      status: "ok",
      service: "twiggy-commerce-api",
      db: "sqlite",
      counts: { restaurants, dishes, flagged_injections: flagged },
      genie_runtime: {
        model: config.geminiApiKey ? config.geminiModel : config.groqModel,
        fallback_model: config.groqApiKey ? config.groqModel : null,
        thinking_level: config.geminiThinkingLevel,
        api_key_configured: Boolean(config.geminiApiKey || config.groqApiKey),
        gemini_configured: Boolean(config.geminiApiKey),
        groq_configured: Boolean(config.groqApiKey),
      },
      simulator: {
        stage_seconds: config.simStageSeconds,
        enforce_open_hours: config.enforceOpenHours,
      },
    });
  });

  // Commerce REST API & Streaming Genie Agent
  app.use("/api", authRouter);
  app.use("/api", catalogRouter);
  app.use("/api", cartRouter);
  app.use("/api", orderRouter);
  app.use("/api", createChatRouter({ customInteractionRunner: options?.customInteractionRunner }));

  // Remote Streamable HTTP MCP Server
  app.post("/mcp", (req, res) => {
    void handleMcpPost(req, res);
  });
  app.get("/mcp", handleMcpMethodNotAllowed);
  app.delete("/mcp", handleMcpMethodNotAllowed);

  // 404 handler
  app.use((_req, res) => {
    res.status(404).json({
      error: { code: "NOT_FOUND", message: "Route not found." },
    });
  });

  // Global error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json(err.toJSON());
      return;
    }
    if (err && typeof err === "object" && "type" in err && (err as { type?: string }).type === "entity.parse.failed") {
      res.status(400).json({
        error: { code: "BAD_REQUEST", message: "Malformed JSON request body." },
      });
      return;
    }
    console.error("[api] unhandled error:", err);
    res.status(500).json({
      error: { code: "INTERNAL_ERROR", message: "Internal server error." },
    });
  });

  return app;
}
