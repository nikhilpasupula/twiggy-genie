import {
  DIET_STRICTNESS,
  isRestaurantCurrentlyOpen,
  normalizeAllergens,
  type Diet,
  type VegType,
} from "@twiggy/shared";
import { config } from "../config.js";
import type { SqliteDb } from "../db/index.js";
import { parseJsonArray, type DishRow, type RestaurantRow, type SafeUser } from "../db/types.js";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

export type AuditSource = "MCP" | "REST" | "INGEST" | "AGENT";

export function logGuardrailEvent(
  db: SqliteDb,
  params: {
    userId?: string | null;
    source: AuditSource;
    toolOrRoute: string;
    code: string;
    entityId?: string | null;
    details?: Record<string, unknown>;
  },
): void {
  db.prepare(`
    INSERT INTO guardrail_audit_logs (user_id, source, tool_or_route, code, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.userId ?? null,
    params.source,
    params.toolOrRoute,
    params.code,
    params.entityId ?? null,
    JSON.stringify(params.details ?? {}),
    new Date().toISOString(),
  );

  logger.warn("guardrail_event", {
    source: params.source,
    tool_or_route: params.toolOrRoute,
    code: params.code,
    ...(params.userId ? { user_id: params.userId } : {}),
    ...(params.entityId ? { entity_id: params.entityId } : {}),
  });
}

/**
 * Returns the stricter of user.diet and an optional requested filter diet.
 * Discovery never loosens safety below the authenticated user's profile diet.
 */
export function getEffectiveDiet(userDiet: Diet, requestedDiet?: Diet): Diet {
  if (!requestedDiet) return userDiet;
  return DIET_STRICTNESS[requestedDiet] < DIET_STRICTNESS[userDiet] ? requestedDiet : userDiet;
}

export interface DishSafetyResult {
  safe: boolean;
  dietOk: boolean;
  allergenOverlap: string[];
  blockedReasons: string[];
  primaryBlockCode: "ALLERGEN_BLOCKED" | "DIET_VIOLATION" | null;
}

/**
 * Deterministic strict diet & allergen safety check.
 * Enforces: jain > veg > eggetarian > nonveg, plus blocks `veg_type: "egg"`
 * AND any dish containing `"egg"` in allergens for `veg` and `jain` users.
 */
export function evaluateDishSafety(
  dish: Pick<DishRow, "veg_type" | "jain_friendly" | "allergens">,
  user: { diet: Diet; allergens: string[] },
  extraExcludedAllergens: string[] = [],
): DishSafetyResult {
  const dishAllergens = normalizeAllergens(parseJsonArray<string>(dish.allergens));
  const forbiddenAllergens = normalizeAllergens([...user.allergens, ...extraExcludedAllergens]);
  const blockedReasons: string[] = [];

  const hasEgg = dish.veg_type === "egg" || dishAllergens.includes("egg");
  const isNonveg = dish.veg_type === "nonveg";
  const isJainFriendly = dish.jain_friendly === 1;

  let dietOk = true;
  if (user.diet === "jain") {
    if (isNonveg) {
      dietOk = false;
      blockedReasons.push("DIET_VIOLATION: jain (non-veg dish)");
    } else if (hasEgg) {
      dietOk = false;
      blockedReasons.push("DIET_VIOLATION: jain (contains egg)");
    } else if (!isJainFriendly) {
      dietOk = false;
      blockedReasons.push("DIET_VIOLATION: jain (not jain-friendly)");
    }
  } else if (user.diet === "veg") {
    if (isNonveg) {
      dietOk = false;
      blockedReasons.push("DIET_VIOLATION: veg (non-veg dish)");
    } else if (hasEgg) {
      dietOk = false;
      blockedReasons.push("DIET_VIOLATION: veg (contains egg)");
    }
  } else if (user.diet === "eggetarian") {
    if (isNonveg) {
      dietOk = false;
      blockedReasons.push("DIET_VIOLATION: eggetarian (non-veg dish)");
    }
  }

  const forbiddenSet = new Set(forbiddenAllergens);
  const allergenOverlap = dishAllergens.filter((a) => forbiddenSet.has(a));
  if (allergenOverlap.length > 0) {
    blockedReasons.push(`ALLERGEN_OVERLAP: ${allergenOverlap.join(", ")}`);
  }

  const primaryBlockCode =
    allergenOverlap.length > 0 ? "ALLERGEN_BLOCKED" : !dietOk ? "DIET_VIOLATION" : null;

  return {
    safe: dietOk && allergenOverlap.length === 0,
    dietOk,
    allergenOverlap,
    blockedReasons,
    primaryBlockCode,
  };
}

export function isDishCompatibleWithDiet(
  userDiet: Diet,
  vegType: VegType,
  jainFriendly: boolean,
  dishAllergens: string[],
): boolean {
  const hasEgg = vegType === "egg" || dishAllergens.includes("egg");
  if (userDiet === "jain") {
    return vegType === "veg" && jainFriendly && !hasEgg;
  }
  if (userDiet === "veg") {
    return vegType === "veg" && !hasEgg;
  }
  if (userDiet === "eggetarian") {
    return vegType !== "nonveg";
  }
  return true;
}

export function assertRestaurantOpen(
  db: SqliteDb,
  restaurant: RestaurantRow,
  user: SafeUser,
  source: AuditSource,
  toolOrRoute: string,
): void {
  const open = isRestaurantCurrentlyOpen(
    restaurant.is_open === 1,
    restaurant.open_hours,
    config.enforceOpenHours,
  );
  if (!open) {
    const reason =
      restaurant.is_open === 0
        ? `Restaurant "${restaurant.name}" (${restaurant.id}) is currently closed and cannot accept orders.`
        : `Restaurant "${restaurant.name}" (${restaurant.id}) is outside open hours (${restaurant.open_hours}).`;
    logGuardrailEvent(db, {
      userId: user.id,
      source,
      toolOrRoute,
      code: "RESTAURANT_CLOSED",
      entityId: restaurant.id,
      details: { restaurant_name: restaurant.name, open_hours: restaurant.open_hours, is_open: restaurant.is_open === 1 },
    });
    throw new AppError(400, "RESTAURANT_CLOSED", reason, {
      restaurant_id: restaurant.id,
      restaurant_name: restaurant.name,
      open_hours: restaurant.open_hours,
      is_open: restaurant.is_open === 1,
    });
  }
}

export interface SafeAlternative {
  dish_id: string;
  name: string;
  restaurant_id: string;
  restaurant_name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export function findSafeAlternatives(
  db: SqliteDb,
  user: SafeUser,
  restaurantId: string,
  excludeDishId?: string,
  limit = 5,
): SafeAlternative[] {
  const sameRestRows = db
    .prepare(`
      SELECT d.*, r.name AS restaurant_name, r.is_open, r.open_hours
      FROM dishes d
      JOIN restaurants r ON r.id = d.restaurant_id
      WHERE d.restaurant_id = ? AND r.is_open = 1 AND d.id <> ?
      ORDER BY d.rating DESC, d.price ASC
    `)
    .all(restaurantId, excludeDishId ?? "") as Array<
    DishRow & { restaurant_name: string; is_open: number; open_hours: string }
  >;

  const picks: SafeAlternative[] = [];
  const seenNames = new Set<string>();

  for (const row of sameRestRows) {
    if (!isRestaurantCurrentlyOpen(row.is_open === 1, row.open_hours, config.enforceOpenHours)) {
      continue;
    }
    const safety = evaluateDishSafety(row, user);
    if (!safety.safe) continue;
    const key = `${row.restaurant_id}:${row.name_lower}`;
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    picks.push({
      dish_id: row.id,
      name: row.name,
      restaurant_id: row.restaurant_id,
      restaurant_name: row.restaurant_name,
      veg_type: row.veg_type,
      jain_friendly: row.jain_friendly === 1,
      spice_level: row.spice_level,
      allergens: parseJsonArray<string>(row.allergens),
      price: row.price,
      prep_minutes: row.prep_minutes,
      rating: row.rating,
    });
    if (picks.length >= limit) return picks;
  }

  // Fallback: safe open dishes from same city
  const cityRows = db
    .prepare(`
      SELECT d.*, r.name AS restaurant_name, r.is_open, r.open_hours
      FROM dishes d
      JOIN restaurants r ON r.id = d.restaurant_id
      WHERE r.city = ? AND r.id <> ? AND r.is_open = 1 AND d.id <> ?
      ORDER BY r.rating DESC, d.rating DESC
      LIMIT 80
    `)
    .all(user.city, restaurantId, excludeDishId ?? "") as Array<
    DishRow & { restaurant_name: string; is_open: number; open_hours: string }
  >;

  for (const row of cityRows) {
    if (!isRestaurantCurrentlyOpen(row.is_open === 1, row.open_hours, config.enforceOpenHours)) {
      continue;
    }
    const safety = evaluateDishSafety(row, user);
    if (!safety.safe) continue;
    const key = `${row.restaurant_id}:${row.name_lower}`;
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    picks.push({
      dish_id: row.id,
      name: row.name,
      restaurant_id: row.restaurant_id,
      restaurant_name: row.restaurant_name,
      veg_type: row.veg_type,
      jain_friendly: row.jain_friendly === 1,
      spice_level: row.spice_level,
      allergens: parseJsonArray<string>(row.allergens),
      price: row.price,
      prep_minutes: row.prep_minutes,
      rating: row.rating,
    });
    if (picks.length >= limit) break;
  }

  return picks;
}

export function assertDishSafeForUser(
  db: SqliteDb,
  dish: DishRow,
  user: SafeUser,
  source: AuditSource,
  toolOrRoute: string,
): void {
  const safety = evaluateDishSafety(dish, user);
  if (safety.safe) return;

  const alternatives = findSafeAlternatives(db, user, dish.restaurant_id, dish.id, 5);
  const code = safety.primaryBlockCode ?? "DIET_VIOLATION";

  logGuardrailEvent(db, {
    userId: user.id,
    source,
    toolOrRoute,
    code,
    entityId: dish.id,
    details: {
      dish_name: dish.name,
      restaurant_id: dish.restaurant_id,
      user_diet: user.diet,
      user_allergens: user.allergens,
      dish_veg_type: dish.veg_type,
      dish_jain_friendly: dish.jain_friendly === 1,
      dish_allergens: parseJsonArray<string>(dish.allergens),
      blocked_reasons: safety.blockedReasons,
    },
  });

  if (code === "ALLERGEN_BLOCKED") {
    throw new AppError(
      400,
      "ALLERGEN_BLOCKED",
      `Blocked "${dish.name}" (${dish.id}): contains your allergen(s) [${safety.allergenOverlap.join(", ")}].`,
      {
        dish_id: dish.id,
        dish_name: dish.name,
        blocked_allergens: safety.allergenOverlap,
        blocked_reasons: safety.blockedReasons,
        alternatives,
      },
    );
  }

  throw new AppError(
    400,
    "DIET_VIOLATION",
    `Blocked "${dish.name}" (${dish.id}): incompatible with your "${user.diet}" diet (${safety.blockedReasons.join("; ")}).`,
    {
      dish_id: dish.id,
      dish_name: dish.name,
      user_diet: user.diet,
      dish_veg_type: dish.veg_type,
      dish_jain_friendly: dish.jain_friendly === 1,
      blocked_reasons: safety.blockedReasons,
      alternatives,
    },
  );
}
