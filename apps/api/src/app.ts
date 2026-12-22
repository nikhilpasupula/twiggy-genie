import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { config } from "./config.js";
import { getDb } from "./db/index.js";
import { makeId } from "./lib/crypto.js";
import { AppError } from "./lib/errors.js";
import { logger } from "./lib/logger.js";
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
        "X-Request-Id",
      ],
      exposedHeaders: ["Mcp-Session-Id", "X-Request-Id", "X-RateLimit-Limit", "X-RateLimit-Remaining", "X-RateLimit-Reset"],
    }),
  );

  // Attach request ID + structured request logging
  app.use((req, res, next) => {
    const incoming = req.headers["x-request-id"];
    const requestId =
      typeof incoming === "string" && incoming.trim().length > 0 && incoming.trim().length <= 128
        ? incoming.trim()
        : makeId("req", 10);
    res.locals.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    const startMs = Date.now();

    res.on("finish", () => {
      const path = (req.originalUrl || req.url).split("?")[0];
      if (path === "/api/health" && res.statusCode < 400) return;
      logger.info("http_request", {
        request_id: requestId,
        method: req.method,
        path,
        status: res.statusCode,
        duration_ms: Date.now() - startMs,
        ...(req.user?.id ? { user_id: req.user.id } : {}),
      });
    });
    next();
  });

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
    const requestId = typeof res.locals.requestId === "string" ? res.locals.requestId : undefined;
    res.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "Route not found.",
        ...(requestId ? { request_id: requestId } : {}),
      },
    });
  });

  // Global structured error handler
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const requestId = typeof res.locals.requestId === "string" ? res.locals.requestId : undefined;
    if (err instanceof AppError) {
      const payload = err.toJSON();
      res.status(err.statusCode).json({
        error: {
          ...payload.error,
          ...(requestId ? { request_id: requestId } : {}),
        },
      });
      return;
    }
    if (err && typeof err === "object" && "type" in err) {
      const errType = (err as { type?: string }).type;
      if (errType === "entity.parse.failed") {
        res.status(400).json({
          error: {
            code: "BAD_REQUEST",
            message: "Malformed JSON request body.",
            ...(requestId ? { request_id: requestId } : {}),
          },
        });
        return;
      }
      if (errType === "entity.too.large") {
        res.status(413).json({
          error: {
            code: "PAYLOAD_TOO_LARGE",
            message: "Request body exceeds the 2MB limit.",
            ...(requestId ? { request_id: requestId } : {}),
          },
        });
        return;
      }
    }
    logger.error("unhandled_api_error", {
      request_id: requestId,
      method: req.method,
      path: (req.originalUrl || req.url).split("?")[0],
      error_name: err instanceof Error ? err.name : "UnknownError",
      error_message: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({
      error: {
        code: "INTERNAL_ERROR",
        message: "Internal server error.",
        ...(requestId ? { request_id: requestId } : {}),
      },
    });
  });

  return app;
}
