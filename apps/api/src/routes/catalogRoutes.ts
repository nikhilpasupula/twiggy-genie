import { Router } from "express";
import {
  CITY_CENTROIDS,
  GetMenuInputSchema,
  SearchRestaurantsInputSchema,
  normalizeAllergens,
  normalizeCity,
} from "@twiggy/shared";
import { getDb } from "../db/index.js";
import type { SafeUser } from "../db/types.js";
import { AppError } from "../lib/errors.js";
import { optionalAuth } from "../middleware/auth.js";
import {
  getRestaurantById,
  getRestaurantMenu,
  searchRestaurants,
} from "../services/catalogService.js";

function getEffectiveBrowseUser(user: SafeUser | undefined, cityParam?: string): SafeUser {
  if (user) return user;
  const city = (cityParam ? normalizeCity(cityParam) : null) ?? "Bengaluru";
  const centroid = CITY_CENTROIDS[city];
  const now = new Date().toISOString();
  return {
    id: "guest",
    email: "guest@twiggy.local",
    name: "Guest",
    address: `${city} Central, ${city}`,
    city,
    lat: centroid.lat,
    lng: centroid.lng,
    diet: "nonveg",
    allergens: [],
    budget: null,
    is_eval_user: false,
    created_at: now,
    updated_at: now,
  };
}

function parseOptionalNumber(val: unknown): number | undefined {
  if (typeof val !== "string" || val.trim() === "") return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function parseOptionalBool(val: unknown, fallback: boolean): boolean {
  if (typeof val !== "string") return fallback;
  if (["true", "1", "yes"].includes(val.toLowerCase())) return true;
  if (["false", "0", "no"].includes(val.toLowerCase())) return false;
  return fallback;
}

function parseList(val: unknown): string[] | undefined {
  if (typeof val !== "string" || !val.trim()) return undefined;
  return normalizeAllergens(val.split(",").map((s) => s.trim()).filter(Boolean));
}

export const catalogRouter = Router();

catalogRouter.get("/restaurants", optionalAuth, (req, res, next) => {
  try {
    const rawCity = typeof req.query.city === "string" ? req.query.city : undefined;
    const rawInput = {
      query: typeof req.query.q === "string" ? req.query.q : typeof req.query.query === "string" ? req.query.query : undefined,
      city: rawCity,
      cuisine: typeof req.query.cuisine === "string" ? req.query.cuisine : undefined,
      max_price: parseOptionalNumber(req.query.max_price),
      min_rating: parseOptionalNumber(req.query.min_rating),
      max_eta_minutes: parseOptionalNumber(req.query.max_eta ?? req.query.max_eta_minutes),
      spice_min: parseOptionalNumber(req.query.spice_min),
      spice_max: parseOptionalNumber(req.query.spice_max),
      diet: typeof req.query.diet === "string" ? req.query.diet : undefined,
      exclude_allergens: parseList(req.query.exclude_allergens),
      include_closed: parseOptionalBool(req.query.include_closed, true),
      sort_by: typeof req.query.sort_by === "string" ? req.query.sort_by : "relevance",
      limit: parseOptionalNumber(req.query.limit) ?? 20,
    };

    const parsed = SearchRestaurantsInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid restaurant search parameters.", {
        issues: parsed.error.issues,
      });
    }

    const user = getEffectiveBrowseUser(req.user, parsed.data.city);
    const result = searchRestaurants(getDb(), user, parsed.data);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

catalogRouter.get("/restaurants/:id", optionalAuth, (req, res, next) => {
  try {
    const user = getEffectiveBrowseUser(req.user);
    const restaurant = getRestaurantById(getDb(), user, req.params.id);
    res.json({ restaurant });
  } catch (err) {
    next(err);
  }
});

catalogRouter.get("/restaurants/:id/menu", optionalAuth, (req, res, next) => {
  try {
    const parsed = GetMenuInputSchema.safeParse({
      restaurant_id: req.params.id,
      query: typeof req.query.q === "string" ? req.query.q : typeof req.query.query === "string" ? req.query.query : undefined,
      max_price: parseOptionalNumber(req.query.max_price),
      spice_min: parseOptionalNumber(req.query.spice_min),
      spice_max: parseOptionalNumber(req.query.spice_max),
      safe_only: parseOptionalBool(req.query.safe_only ?? req.query.diet_filter, false),
    });

    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid menu query parameters.", {
        issues: parsed.error.issues,
      });
    }

    const user = getEffectiveBrowseUser(req.user);
    const result = getRestaurantMenu(getDb(), user, {
      ...parsed.data,
      exclude_allergens: parseList(req.query.exclude_allergens),
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});
