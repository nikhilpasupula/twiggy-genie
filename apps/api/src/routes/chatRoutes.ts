import { Router } from "express";
import { z } from "zod";
import {
  createChatSession,
  deleteChatSession,
  getChatSessionWithMessages,
  listChatSessions,
  listRecentGuardrailLogs,
} from "../agent/chatStore.js";
import { runGenieChat, type InteractionRunner } from "../agent/genie.js";
import type { GenieStreamEvent } from "../agent/types.js";
import { config } from "../config.js";
import { getDb } from "../db/index.js";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";
import { extractBearerToken } from "../lib/jwt.js";
import { requireAuth } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rateLimit.js";

const ChatRequestSchema = z.object({
  message: z.string().trim().min(1, "Message cannot be empty.").max(2000),
  session_id: z.string().trim().min(1).max(80).optional(),
});

const CreateSessionSchema = z.object({
  title: z.string().trim().max(80).optional(),
});

export function createChatRouter(options?: { customInteractionRunner?: InteractionRunner }) {
  const router = Router();
  const chatRateLimiter = createRateLimiter({
    name: "chat",
    windowMs: config.rateLimitWindowMs,
    max: config.rateLimitChatMax,
  });

  router.get("/chat/sessions", requireAuth, (req, res, next) => {
    try {
      res.json({ sessions: listChatSessions(getDb(), req.user!.id) });
    } catch (err) {
      next(err);
    }
  });

  router.post("/chat/sessions", requireAuth, (req, res, next) => {
    try {
      const parsed = CreateSessionSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Invalid session payload.", {
          issues: parsed.error.issues,
        });
      }
      const session = createChatSession(getDb(), req.user!.id, parsed.data.title);
      res.status(201).json({ session });
    } catch (err) {
      next(err);
    }
  });

  router.get("/chat/sessions/:id", requireAuth, (req, res, next) => {
    try {
      const result = getChatSessionWithMessages(getDb(), req.user!.id, req.params.id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.delete("/chat/sessions/:id", requireAuth, (req, res, next) => {
    try {
      const deleted = deleteChatSession(getDb(), req.user!.id, req.params.id);
      if (!deleted) {
        throw new AppError(404, "SESSION_NOT_FOUND", `Chat session "${req.params.id}" was not found.`);
      }
      res.json({ deleted: true, session_id: req.params.id });
    } catch (err) {
      next(err);
    }
  });

  router.get("/guardrails/logs", requireAuth, (req, res, next) => {
    try {
      const limitRaw = typeof req.query.limit === "string" ? Number.parseInt(req.query.limit, 10) : 30;
      const limit = Number.isFinite(limitRaw) ? Math.min(100, Math.max(1, limitRaw)) : 30;
      res.json({ logs: listRecentGuardrailLogs(getDb(), req.user!.id, limit) });
    } catch (err) {
      next(err);
    }
  });

  /**
   * Streaming Genie Agent endpoint (SSE).
   * Emits: session, status, tool_start, tool_result, guardrail, cart_update,
   *        order_preview, order_placed, text_delta, done, error.
   */
  router.post("/chat", requireAuth, chatRateLimiter, async (req, res, next) => {
    try {
      const parsed = ChatRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Invalid chat message payload.", {
          issues: parsed.error.issues,
        });
      }

      const userToken = extractBearerToken(req.headers.authorization);
      if (!userToken) {
        throw new AppError(401, "UNAUTHORIZED", "Missing Bearer token.");
      }

      // Dynamically target the exact listening port so ephemeral test servers & prod both work
      const localPort = req.socket.localPort || config.port;
      const mcpUrl = config.mcpServerUrl || `http://127.0.0.1:${localPort}/mcp`;

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders();

      const writeEvent = (evt: GenieStreamEvent) => {
        if (res.writableEnded || res.destroyed) return;
        res.write(`event: ${evt.event}\n`);
        res.write(`data: ${JSON.stringify(evt.data)}\n\n`);
      };

      const heartbeat = setInterval(() => {
        if (!res.writableEnded && !res.destroyed) {
          res.write(": ping\n\n");
        }
      }, 15000);

      req.on("close", () => {
        clearInterval(heartbeat);
      });

      try {
        await runGenieChat({
          db: getDb(),
          user: req.user!,
          userToken,
          mcpUrl,
          message: parsed.data.message,
          sessionId: parsed.data.session_id,
          onEvent: writeEvent,
          customInteractionRunner: options?.customInteractionRunner,
        });
      } catch (err) {
        const code = err instanceof AppError ? err.code : "AGENT_ERROR";
        const message = err instanceof Error ? err.message : "Failed to run Genie agent.";
        logger.error("chat_stream_error", {
          request_id: typeof res.locals.requestId === "string" ? res.locals.requestId : undefined,
          user_id: req.user?.id,
          session_id: parsed.data.session_id,
          code,
          message,
        });
        writeEvent({ event: "error", data: { code, message } });
      } finally {
        clearInterval(heartbeat);
        if (!res.writableEnded) {
          res.end();
        }
      }
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export const chatRouter = createChatRouter();
