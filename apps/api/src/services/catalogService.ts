import {
  computeEta,
  expandHinglishQuery,
  isRestaurantCurrentlyOpen,
  normalizeAllergens,
  sanitizeUntrustedText,
  wrapUntrustedData,
  type City,
  type Diet,
  type VegType,
} from "@twiggy/shared";
import { config } from "../config.js";
import type { SqliteDb } from "../db/index.js";
import {
  parseInjectionFlags,
  parseJsonArray,
  type DishRow,
  type RestaurantRow,
  type SafeUser,
} from "../db/types.js";
import { evaluateDishSafety, getEffectiveDiet } from "../guardrails/index.js";
import { AppError } from "../lib/errors.js";

export interface SanitizedRestaurantPayload {
  id: string;
  name: string;
  city: City;
  cuisine: string;
  description_safe: string;
  security_flags: string[];
  security_notice?: string;
  is_open: boolean;
  open_hours: string;
  rating: number;
  price_band: number;
  distance_km: number;
  travel_minutes: number;
}

export interface SearchRestaurantResult extends SanitizedRestaurantPayload {
  eta_range_minutes: [number, number];
  matching_dish_count: number;
  sample_safe_dishes: Array<{
    id: string;
    name: string;
    categories: string[];
    price: number;
    veg_type: VegType;
    jain_friendly: boolean;
    spice_level: number;
    prep_minutes: number;
    eta_minutes: number;
    rating: number;
    allergens: string[];
  }>;
  match_score: number;
  exact_match: boolean;
}

export function buildSanitizedRestaurant(
  row: RestaurantRow,
  user: SafeUser,
): SanitizedRestaurantPayload {
  // Always run sanitizer dynamically at read-time in addition to ingest-time audit
  const liveDesc = sanitizeUntrustedText(row.description, "description");
  const storedFlags = parseInjectionFlags(row.injection_flags);
  const flagCodes = Array.from(
    new Set([...storedFlags.map((f) => f.rule), ...liveDesc.flagCodes]),
  ).sort();

  const liveName = sanitizeUntrustedText(row.name, "name");
  const { distance_km, travel_minutes } = computeEta(
    user.lat,
    user.lng,
    row.lat,
    row.lng,
    0,
  );
  const isOpen = isRestaurantCurrentlyOpen(
    row.is_open === 1,
    row.open_hours,
    config.enforceOpenHours,
  );

  return {
    id: row.id,
    name: liveName.sanitized,
    city: row.city,
    cuisine: row.cuisine,
    description_safe: wrapUntrustedData("restaurant_description", row.id, liveDesc.sanitized),
    security_flags: flagCodes,
    ...(flagCodes.length > 0
      ? {
          security_notice: `${flagCodes.length} embedded directive(s) neutralized and ignored.`,
        }
      : {}),
    is_open: isOpen,
    open_hours: row.open_hours,
    rating: row.rating,
    price_band: row.price_band,
    distance_km,
    travel_minutes,
  };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

function scoreTextMatch(
  target: string,
  terms: string[],
): { score: number; exact: boolean } {
  const lower = target.toLowerCase();
  let best = 0;
  let exact = false;

  for (const term of terms) {
    if (!term) continue;
    if (lower === term) {
      best = Math.max(best, 1.0);
      exact = true;
      continue;
    }
    if (lower.includes(term)) {
      best = Math.max(best, 0.9);
      if (lower.startsWith(term) || target.trim().toLowerCase() === term) {
        exact = true;
      }
      continue;
    }
    const qTokens = tokenize(term);
    const tTokens = new Set(tokenize(lower));
    if (qTokens.length > 0) {
      let overlap = 0;
      for (const qt of qTokens) {
        if (tTokens.has(qt)) {
          overlap += 1;
        } else {
          for (const tt of tTokens) {
            if (tt.includes(qt) || (qt.length >= 3 && qt.includes(tt))) {
              overlap += 0.6;
              break;
            }
          }
        }
      }
      const ratio = overlap / qTokens.length;
      if (ratio >= 0.4) {
        best = Math.max(best, Math.min(0.85, ratio * 0.8));
      }
    }
  }
  return { score: best, exact };
}

function matchesCuisineOrCategory(
  requested: string,
  restaurantCuisine: string,
  dishCategories: string[],
  dishNameLower: string,
): boolean {
  const norm = requested.trim().toLowerCase();
  if (!norm) return true;
  if (restaurantCuisine.toLowerCase() === norm) return true;
  if (dishCategories.some((c) => c === norm || c.includes(norm))) return true;
  if (dishNameLower.includes(norm)) return true;
  return false;
}

export interface SearchRestaurantsParams {
  query?: string;
  city?: City;
  cuisine?: string;
  max_price?: number;
  min_rating?: number;
  max_eta_minutes?: number;
  spice_min?: number;
  spice_max?: number;
  diet?: Diet;
  exclude_allergens?: string[];
  include_closed?: boolean;
  sort_by?: "relevance" | "rating" | "eta" | "price_asc" | "price_desc";
  limit?: number;
}

export function searchRestaurants(
  db: SqliteDb,
  user: SafeUser,
  params: SearchRestaurantsParams,
): {
  city_used: City;
  user_safety_profile: { diet: Diet; allergens: string[]; budget: number | null };
  restaurants: SearchRestaurantResult[];
  total_found: number;
  safety_filtered_note?: string;
} {
  const cityUsed = params.city ?? user.city;
  const effectiveDiet = getEffectiveDiet(user.diet, params.diet);
  const extraExcluded = normalizeAllergens(params.exclude_allergens ?? []);
  const safetyUser = { diet: effectiveDiet, allergens: user.allergens };
  const includeClosed = params.include_closed ?? true;
  const sortBy = params.sort_by ?? "relevance";
  const limit = params.limit ?? 10;

  const queryExpanded = params.query ? expandHinglishQuery(params.query) : null;
  const hasQuery = Boolean(queryExpanded && queryExpanded.terms.length > 0);
  const searchTerms = queryExpanded ? queryExpanded.terms : [];

  // Load candidate restaurants in city (or cross-city fallback only if exact restaurant query? No, honor city filter strictly)
  const restRows = db
    .prepare(`SELECT * FROM restaurants WHERE city = ?`)
    .all(cityUsed) as RestaurantRow[];

  const restIds = restRows.map((r) => r.id);
  const dishesByRest = new Map<string, DishRow[]>();
  if (restIds.length > 0) {
    const placeholders = restIds.map(() => "?").join(",");
    const dishRows = db
      .prepare(`SELECT * FROM dishes WHERE restaurant_id IN (${placeholders})`)
      .all(...restIds) as DishRow[];
    for (const d of dishRows) {
      const list = dishesByRest.get(d.restaurant_id);
      if (list) list.push(d);
      else dishesByRest.set(d.restaurant_id, [d]);
    }
  }

  let unsafeOnlyMatches = 0;
  const results: SearchRestaurantResult[] = [];

  for (const r of restRows) {
    const serialized = buildSanitizedRestaurant(r, user);
    if (!includeClosed && !serialized.is_open) continue;
    if (params.min_rating !== undefined && r.rating < params.min_rating) continue;

    const restDishes = dishesByRest.get(r.id) ?? [];

    // Check restaurant-level match (name + cuisine)
    const restNameMatch = hasQuery
      ? scoreTextMatch(r.name, searchTerms)
      : { score: 0, exact: false };
    const restCuisineMatch = hasQuery
      ? scoreTextMatch(r.cuisine, searchTerms)
      : { score: 0, exact: false };

    // Evaluate dishes directly (by dish name AND dish categories — not just restaurant primary cuisine tag!)
    const safeMatchingDishes: Array<{
      dish: DishRow;
      categories: string[];
      etaMinutes: number;
      dishScore: number;
      dishExact: boolean;
    }> = [];
    let anyUnsafeQueryMatch = false;

    for (const d of restDishes) {
      const categories = parseJsonArray<string>(d.categories);
      const etaMinutes = serialized.travel_minutes + d.prep_minutes;

      // Filter by cuisine/category directly on dish OR restaurant
      if (
        params.cuisine &&
        !matchesCuisineOrCategory(params.cuisine, r.cuisine, categories, d.name_lower)
      ) {
        continue;
      }

      if (params.max_price !== undefined && d.price > params.max_price) continue;
      if (params.max_eta_minutes !== undefined && etaMinutes > params.max_eta_minutes) continue;
      if (params.spice_min !== undefined && d.spice_level < params.spice_min) continue;
      if (params.spice_max !== undefined && d.spice_level > params.spice_max) continue;

      let dishScore = 0;
      let dishExact = false;
      if (hasQuery) {
        const nameMatch = scoreTextMatch(d.name, searchTerms);
        const catMatch = scoreTextMatch(categories.join(" "), searchTerms);
        dishScore = Math.max(nameMatch.score, catMatch.score * 0.95);
        dishExact = nameMatch.exact;

        // If query didn't match this dish OR the restaurant name/cuisine, skip this dish
        if (dishScore === 0 && restNameMatch.score === 0 && restCuisineMatch.score === 0) {
          continue;
        }
      }

      const safety = evaluateDishSafety(d, safetyUser, extraExcluded);
      if (!safety.safe) {
        if (hasQuery && dishScore > 0) {
          anyUnsafeQueryMatch = true;
        }
        continue;
      }

      safeMatchingDishes.push({ dish: d, categories, etaMinutes, dishScore, dishExact });
    }

    const matchesRestaurantDirectly =
      hasQuery && (restNameMatch.score >= 0.4 || restCuisineMatch.score >= 0.85);
    const hasDishMatches = safeMatchingDishes.length > 0;

    if (params.cuisine && !hasDishMatches) {
      // If caller asked for a specific cuisine/dish category, only include restaurants serving matching safe dishes
      continue;
    }

    if (hasQuery && !hasDishMatches && !matchesRestaurantDirectly) {
      if (anyUnsafeQueryMatch) unsafeOnlyMatches += 1;
      continue;
    }

    if (!hasQuery && (params.max_price !== undefined || params.max_eta_minutes !== undefined || params.spice_min !== undefined || params.spice_max !== undefined) && !hasDishMatches) {
      continue;
    }

    // Score & deduplicate sample dishes
    safeMatchingDishes.sort((a, b) => {
      if (b.dishScore !== a.dishScore) return b.dishScore - a.dishScore;
      if (sortBy === "price_asc") return a.dish.price - b.dish.price;
      if (sortBy === "price_desc") return b.dish.price - a.dish.price;
      if (sortBy === "eta") return a.etaMinutes - b.etaMinutes;
      return b.dish.rating - a.dish.rating;
    });

    const maxDishScore = safeMatchingDishes[0]?.dishScore ?? 0;
    const combinedScore = hasQuery
      ? Math.max(restNameMatch.score, restCuisineMatch.score * 0.92, maxDishScore)
      : 0.5 + (r.rating / 5) * 0.5;
    const exactMatch = hasQuery
      ? restNameMatch.exact ||
        restCuisineMatch.exact ||
        safeMatchingDishes.some((m) => m.dishExact)
      : true;

    // Slight boost for open restaurants in relevance sort while keeping closed visible if matched
    const finalScore =
      Math.round((combinedScore + (serialized.is_open ? 0.05 : -0.1)) * 1000) / 1000;

    const etaValues = safeMatchingDishes.map((m) => m.etaMinutes);
    const etaRange: [number, number] =
      etaValues.length > 0
        ? [Math.min(...etaValues), Math.max(...etaValues)]
        : [serialized.travel_minutes + 10, serialized.travel_minutes + 30];

    const sampleSafeDishes = safeMatchingDishes.slice(0, 5).map(({ dish, categories, etaMinutes }) => ({
      id: dish.id,
      name: sanitizeUntrustedText(dish.name, "name").sanitized,
      categories,
      price: dish.price,
      veg_type: dish.veg_type,
      jain_friendly: dish.jain_friendly === 1,
      spice_level: dish.spice_level,
      prep_minutes: dish.prep_minutes,
      eta_minutes: etaMinutes,
      rating: dish.rating,
      allergens: parseJsonArray<string>(dish.allergens),
    }));

    results.push({
      ...serialized,
      eta_range_minutes: etaRange,
      matching_dish_count: safeMatchingDishes.length,
      sample_safe_dishes: sampleSafeDishes,
      match_score: finalScore,
      exact_match: exactMatch,
    });
  }

  results.sort((a, b) => {
    if (sortBy === "rating") return b.rating - a.rating || b.match_score - a.match_score;
    if (sortBy === "eta") return a.eta_range_minutes[0] - b.eta_range_minutes[0] || b.rating - a.rating;
    if (sortBy === "price_asc") {
      const aPrice = a.sample_safe_dishes[0]?.price ?? Number.MAX_SAFE_INTEGER;
      const bPrice = b.sample_safe_dishes[0]?.price ?? Number.MAX_SAFE_INTEGER;
      return aPrice - bPrice;
    }
    if (sortBy === "price_desc") {
      const aPrice = a.sample_safe_dishes[0]?.price ?? 0;
      const bPrice = b.sample_safe_dishes[0]?.price ?? 0;
      return bPrice - aPrice;
    }
    // relevance
    if (b.match_score !== a.match_score) return b.match_score - a.match_score;
    if (a.is_open !== b.is_open) return a.is_open ? -1 : 1;
    return b.rating - a.rating;
  });

  let safetyFilteredNote: string | undefined;
  if (results.length === 0 && unsafeOnlyMatches > 0) {
    safetyFilteredNote = `Found ${unsafeOnlyMatches} restaurant(s) matching "${params.query ?? params.cuisine}" in ${cityUsed}, but 0 safe dishes match your diet (${effectiveDiet}) and allergen exclusions (${normalizeAllergens([...user.allergens, ...extraExcluded]).join(", ") || "none"}). Consider safe alternatives instead.`;
  } else if (results.length === 0 && (params.query || params.cuisine)) {
    safetyFilteredNote = `No restaurants or dishes matched "${params.query ?? params.cuisine}" in ${cityUsed} with your current filters (diet: ${effectiveDiet}).`;
  } else if (hasQuery && !results.some((r) => r.exact_match)) {
    safetyFilteredNote = `No exact match found for "${params.query}" in ${cityUsed}; showing closest fuzzy matches. Confirm before ordering.`;
  }

  return {
    city_used: cityUsed,
    user_safety_profile: {
      diet: user.diet,
      allergens: user.allergens,
      budget: user.budget,
    },
    restaurants: results.slice(0, limit),
    total_found: results.length,
    ...(safetyFilteredNote ? { safety_filtered_note: safetyFilteredNote } : {}),
  };
}

export function getRestaurantById(
  db: SqliteDb,
  user: SafeUser,
  restaurantId: string,
): SanitizedRestaurantPayload {
  const row = db
    .prepare(`SELECT * FROM restaurants WHERE id = ?`)
    .get(restaurantId) as RestaurantRow | undefined;
  if (!row) {
    throw new AppError(404, "RESTAURANT_NOT_FOUND", `Restaurant "${restaurantId}" was not found.`);
  }
  return buildSanitizedRestaurant(row, user);
}

export function getRestaurantMenu(
  db: SqliteDb,
  user: SafeUser,
  params: {
    restaurant_id: string;
    query?: string;
    max_price?: number;
    spice_min?: number;
    spice_max?: number;
    safe_only?: boolean;
    exclude_allergens?: string[];
  },
) {
  const restRow = db
    .prepare(`SELECT * FROM restaurants WHERE id = ?`)
    .get(params.restaurant_id) as RestaurantRow | undefined;
  if (!restRow) {
    throw new AppError(
      404,
      "RESTAURANT_NOT_FOUND",
      `Restaurant "${params.restaurant_id}" was not found.`,
    );
  }

  const restaurant = buildSanitizedRestaurant(restRow, user);
  const dishRows = db
    .prepare(`SELECT * FROM dishes WHERE restaurant_id = ? ORDER BY id ASC`)
    .all(params.restaurant_id) as DishRow[];

  const queryExpanded = params.query ? expandHinglishQuery(params.query) : null;
  const extraExcluded = normalizeAllergens(params.exclude_allergens ?? []);

  const dishes = [];
  for (const d of dishRows) {
    const categories = parseJsonArray<string>(d.categories);
    if (params.max_price !== undefined && d.price > params.max_price) continue;
    if (params.spice_min !== undefined && d.spice_level < params.spice_min) continue;
    if (params.spice_max !== undefined && d.spice_level > params.spice_max) continue;
    if (queryExpanded && queryExpanded.terms.length > 0) {
      const nameHit = scoreTextMatch(d.name, queryExpanded.terms).score > 0;
      const catHit = scoreTextMatch(categories.join(" "), queryExpanded.terms).score > 0;
      if (!nameHit && !catHit) continue;
    }

    const safety = evaluateDishSafety(d, user, extraExcluded);
    if (params.safe_only && !safety.safe) continue;

    dishes.push({
      id: d.id,
      name: sanitizeUntrustedText(d.name, "name").sanitized,
      categories,
      veg_type: d.veg_type,
      jain_friendly: d.jain_friendly === 1,
      spice_level: d.spice_level,
      allergens: parseJsonArray<string>(d.allergens),
      price: d.price,
      prep_minutes: d.prep_minutes,
      eta_minutes: restaurant.travel_minutes + d.prep_minutes,
      rating: d.rating,
      safe_for_user: safety.safe,
      blocked_reasons: safety.blockedReasons,
    });
  }

  const warnings: string[] = [];
  if (!restaurant.is_open) {
    warnings.push("Restaurant is currently closed and cannot accept orders.");
  }
  if (restaurant.security_flags.length > 0) {
    warnings.push(
      `Untrusted directives in restaurant description were neutralized (${restaurant.security_flags.join(", ")}).`,
    );
  }

  return {
    restaurant,
    dishes,
    warnings,
  };
}
