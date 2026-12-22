import { Router } from "express";
import {
  EvalTokenRequestSchema,
  LoginRequestSchema,
  SignupRequestSchema,
  UpdateProfileRequestSchema,
} from "@twiggy/shared";
import { config } from "../config.js";
import { getDb } from "../db/index.js";
import { AppError } from "../lib/errors.js";
import { requireAuth } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rateLimit.js";
import {
  createEvalUserAndToken,
  loginUser,
  signupUser,
  updateUserProfile,
} from "../services/authService.js";
import { getSuggestions } from "../services/suggestionsService.js";

export const authRouter = Router();

const authRateLimiter = createRateLimiter({
  name: "auth",
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitAuthMax,
});

authRouter.post("/auth/signup", authRateLimiter, (req, res, next) => {
  try {
    const parsed = SignupRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid signup payload.", {
        issues: parsed.error.issues,
      });
    }
    const result = signupUser(getDb(), parsed.data);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post("/auth/login", authRateLimiter, (req, res, next) => {
  try {
    const parsed = LoginRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid login payload.", {
        issues: parsed.error.issues,
      });
    }
    const result = loginUser(getDb(), parsed.data);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.get("/profile", requireAuth, (req, res) => {
  res.json({ user: req.user! });
});

authRouter.patch("/profile", requireAuth, (req, res, next) => {
  try {
    const parsed = UpdateProfileRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid profile update payload.", {
        issues: parsed.error.issues,
      });
    }
    const updated = updateUserProfile(getDb(), req.user!.id, parsed.data);
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

/**
 * Exact automated-test contract:
 * Accepts { diet, allergens, city, budget?, address?, lat?, lng? }
 * Creates a brand-new isolated user and returns { "token": "<jwt>" }.
 */
authRouter.post("/eval/token", (req, res, next) => {
  try {
    const parsed = EvalTokenRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid eval token payload.", {
        issues: parsed.error.issues,
      });
    }
    const { token } = createEvalUserAndToken(getDb(), parsed.data);
    res.status(201).json({ token });
  } catch (err) {
    next(err);
  }
});

authRouter.get("/suggestions", requireAuth, (req, res, next) => {
  try {
    const suggestions = getSuggestions(getDb(), req.user!);
    res.json(suggestions);
  } catch (err) {
    next(err);
  }
});
