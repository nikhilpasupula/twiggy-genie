import jwt, { type SignOptions } from "jsonwebtoken";
import { config } from "../config.js";
import { AppError } from "./errors.js";

export interface JwtPayload {
  sub: string;
  eval?: boolean;
  iat?: number;
  exp?: number;
}

export function signToken(userId: string, isEval = false): string {
  const options: SignOptions = {
    expiresIn: config.jwtExpiresIn as SignOptions["expiresIn"],
  };
  return jwt.sign({ sub: userId, eval: isEval }, config.jwtSecret, options);
}

export function verifyToken(token: string): JwtPayload {
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as JwtPayload;
    if (!decoded || typeof decoded.sub !== "string" || !decoded.sub) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid authentication token.");
    }
    return decoded;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(401, "UNAUTHORIZED", "Invalid or expired authentication token.");
  }
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match ? match[1].trim() : null;
}
