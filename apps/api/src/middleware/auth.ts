import type { NextFunction, Request, Response } from "express";
import { getDb } from "../db/index.js";
import type { SafeUser } from "../db/types.js";
import { AppError } from "../lib/errors.js";
import { extractBearerToken, verifyToken } from "../lib/jwt.js";
import { requireUserById } from "../services/authService.js";

declare global {
  namespace Express {
    interface Request {
      user?: SafeUser;
      tokenPayload?: { sub: string; eval?: boolean };
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw new AppError(401, "UNAUTHORIZED", "Missing Authorization: Bearer <token> header.");
    }
    const payload = verifyToken(token);
    const user = requireUserById(getDb(), payload.sub);
    req.user = user;
    req.tokenPayload = payload;
    next();
  } catch (err) {
    next(err);
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (token) {
      const payload = verifyToken(token);
      req.user = requireUserById(getDb(), payload.sub);
      req.tokenPayload = payload;
    }
    next();
  } catch (err) {
    next(err);
  }
}
