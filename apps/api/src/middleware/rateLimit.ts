import type { NextFunction, Request, Response } from "express";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

export interface RateLimitOptions {
  /** Logical limiter bucket name for logs and isolation */
  name: string;
  /** Window duration in milliseconds */
  windowMs: number;
  /** Max allowed requests per key within windowMs */
  max: number;
  /** Optional custom key extractor (defaults to client IP or user id when available) */
  keyGenerator?: (req: Request) => string;
  /** Skip rate limiting for matching requests */
  skip?: (req: Request) => boolean;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

function getClientIp(req: Request): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

export function createRateLimiter(options: RateLimitOptions) {
  const buckets = new Map<string, BucketEntry>();

  // Periodic cleanup of expired buckets; unref() so Node/Vitest exits cleanly.
  const sweepIntervalMs = Math.max(30_000, Math.min(options.windowMs, 120_000));
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }, sweepIntervalMs);
  timer.unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    if (options.skip?.(req)) {
      next();
      return;
    }

    const now = Date.now();
    const rawKey = options.keyGenerator
      ? options.keyGenerator(req)
      : req.user?.id
        ? `user:${req.user.id}`
        : `ip:${getClientIp(req)}`;
    const bucketKey = `${options.name}:${rawKey}`;

    let entry = buckets.get(bucketKey);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + options.windowMs };
      buckets.set(bucketKey, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, options.max - entry.count);
    const retryAfterSecs = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

    res.setHeader("X-RateLimit-Limit", String(options.max));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > options.max) {
      res.setHeader("Retry-After", String(retryAfterSecs));
      logger.warn("rate_limit_exceeded", {
        limiter: options.name,
        key: rawKey,
        path: req.originalUrl || req.url,
        method: req.method,
        limit: options.max,
        retry_after_seconds: retryAfterSecs,
      });
      next(
        new AppError(
          429,
          "RATE_LIMITED",
          `Too many requests to ${options.name}. Please retry in ${retryAfterSecs}s.`,
          { retry_after_seconds: retryAfterSecs, limit: options.max },
        ),
      );
      return;
    }

    next();
  };
}
