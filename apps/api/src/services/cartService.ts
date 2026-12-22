import {
  HIGH_VALUE_THRESHOLD_INR,
  computeEta,
  computeOrderPricing,
  isRestaurantCurrentlyOpen,
  sanitizeUntrustedText,
  type VegType,
} from "@twiggy/shared";
import { config } from "../config.js";
import type { SqliteDb } from "../db/index.js";
import {
  parseJsonArray,
  type CartRow,
  type DishRow,
  type RestaurantRow,
  type SafeUser,
} from "../db/types.js";
import {
  assertDishSafeForUser,
  assertRestaurantOpen,
  evaluateDishSafety,
  type AuditSource,
} from "../guardrails/index.js";
import { makeId } from "../lib/crypto.js";
import { AppError } from "../lib/errors.js";

export interface CartItemSnapshot {
  dish_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  prep_minutes: number;
  safe_for_user: boolean;
  blocked_reasons: string[];
}

export interface CartSnapshot {
  empty: boolean;
  restaurant: {
    id: string;
    name: string;
    city: string;
    is_open: boolean;
    open_hours: string;
    distance_km: number;
    travel_minutes: number;
  } | null;
  items: CartItemSnapshot[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  prep_minutes: number;
  travel_minutes: number;
  eta_minutes: number | null;
  requires_high_value_confirmation: boolean;
  exceeds_user_budget: boolean;
  delivery_address: string;
  warnings: string[];
}

export function ensureUserCart(db: SqliteDb, userId: string): CartRow {
  const existing = db.prepare(`SELECT * FROM carts WHERE user_id = ?`).get(userId) as
    | CartRow
    | undefined;
  if (existing) return existing;

  const id = makeId("cart", 10);
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO carts (id, user_id, restaurant_id, updated_at) VALUES (?, ?, NULL, ?)`).run(
    id,
    userId,
    now,
  );
  return db.prepare(`SELECT * FROM carts WHERE id = ?`).get(id) as CartRow;
}

function invalidateOpenPreviews(db: SqliteDb, userId: string): void {
  db.prepare(`
    UPDATE order_previews
    SET expires_at = ?
    WHERE user_id = ? AND consumed_at IS NULL
  `).run(new Date(Date.now() - 1000).toISOString(), userId);
}

export function getCartSnapshot(db: SqliteDb, user: SafeUser): CartSnapshot {
  const cart = ensureUserCart(db, user.id);

  const rows = db
    .prepare(`
      SELECT ci.dish_id, ci.quantity, d.name, d.price, d.veg_type, d.jain_friendly,
             d.spice_level, d.allergens, d.prep_minutes, d.restaurant_id
      FROM cart_items ci
      JOIN dishes d ON d.id = ci.dish_id
      WHERE ci.cart_id = ?
      ORDER BY ci.added_at ASC, ci.dish_id ASC
    `)
    .all(cart.id) as Array<{
    dish_id: string;
    quantity: number;
    name: string;
    price: number;
    veg_type: VegType;
    jain_friendly: number;
    spice_level: number;
    allergens: string;
    prep_minutes: number;
    restaurant_id: string;
  }>;

  if (rows.length === 0) {
    return {
      empty: true,
      restaurant: null,
      items: [],
      subtotal: 0,
      delivery_fee: 0,
      taxes: 0,
      total: 0,
      prep_minutes: 0,
      travel_minutes: 0,
      eta_minutes: null,
      requires_high_value_confirmation: false,
      exceeds_user_budget: false,
      delivery_address: user.address,
      warnings: [],
    };
  }

  const restaurantId = cart.restaurant_id ?? rows[0].restaurant_id;
  const restaurant = db
    .prepare(`SELECT * FROM restaurants WHERE id = ?`)
    .get(restaurantId) as RestaurantRow | undefined;

  if (!restaurant) {
    throw new AppError(500, "INTERNAL_ERROR", "Cart references a missing restaurant.");
  }

  const isOpen = isRestaurantCurrentlyOpen(
    restaurant.is_open === 1,
    restaurant.open_hours,
    config.enforceOpenHours,
  );
  const { distance_km, travel_minutes } = computeEta(
    user.lat,
    user.lng,
    restaurant.lat,
    restaurant.lng,
    0,
  );

  const warnings: string[] = [];
  if (!isOpen) {
    warnings.push(`Restaurant "${restaurant.name}" (${restaurant.id}) is currently closed.`);
  }

  let subtotal = 0;
  let maxPrep = 0;

  const items: CartItemSnapshot[] = rows.map((row) => {
    const unitPrice = row.price; // always refreshed from dishes table
    const lineTotal = unitPrice * row.quantity;
    subtotal += lineTotal;
    maxPrep = Math.max(maxPrep, row.prep_minutes);

    const safety = evaluateDishSafety(row, user);
    if (!safety.safe) {
      warnings.push(
        `Dish "${row.name}" (${row.dish_id}) violates your current safety profile: ${safety.blockedReasons.join(", ")}.`,
      );
    }

    return {
      dish_id: row.dish_id,
      name: sanitizeUntrustedText(row.name, "name").sanitized,
      quantity: row.quantity,
      unit_price: unitPrice,
      line_total: lineTotal,
      veg_type: row.veg_type,
      jain_friendly: row.jain_friendly === 1,
      spice_level: row.spice_level,
      allergens: parseJsonArray<string>(row.allergens),
      prep_minutes: row.prep_minutes,
      safe_for_user: safety.safe,
      blocked_reasons: safety.blockedReasons,
    };
  });

  const pricing = computeOrderPricing(subtotal, distance_km);
  const etaMinutes = maxPrep + travel_minutes;
  const requiresHighValue = pricing.total > config.highValueThresholdInr;
  const exceedsBudget = user.budget !== null && pricing.total > user.budget;

  if (requiresHighValue) {
    warnings.push(
      `Order total ₹${pricing.total} exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Explicit second confirmation is required before placing.`,
    );
  }
  if (exceedsBudget) {
    warnings.push(
      `Order total ₹${pricing.total} exceeds your saved budget preference of ₹${user.budget}.`,
    );
  }

  return {
    empty: false,
    restaurant: {
      id: restaurant.id,
      name: sanitizeUntrustedText(restaurant.name, "name").sanitized,
      city: restaurant.city,
      is_open: isOpen,
      open_hours: restaurant.open_hours,
      distance_km,
      travel_minutes,
    },
    items,
    subtotal: pricing.subtotal,
    delivery_fee: pricing.delivery_fee,
    taxes: pricing.taxes,
    total: pricing.total,
    prep_minutes: maxPrep,
    travel_minutes,
    eta_minutes: etaMinutes,
    requires_high_value_confirmation: requiresHighValue,
    exceeds_user_budget: exceedsBudget,
    delivery_address: user.address,
    warnings,
  };
}

export function addOrUpdateCartItem(
  db: SqliteDb,
  user: SafeUser,
  input: {
    dish_id: string;
    quantity: number;
    replace_cart?: boolean;
    mode?: "increment" | "set";
    /** Optional caller-supplied restaurant_id; ignored if omitted or mismatched since dish_id is globally unique. */
    restaurant_id?: string;
  },
  source: AuditSource,
  toolOrRoute: string,
): CartSnapshot {
  const mode = input.mode ?? "increment";
  const replaceCart = input.replace_cart ?? false;

  // Strictly look up by dish_id (globally unique D0001-D3000 across all 3,000 dishes;
  // 739 duplicate dish names exist). Any omitted or mismatched restaurant_id is
  // automatically resolved to dish.restaurant_id below while all guardrails stay enforced.
  const dish = db.prepare(`SELECT * FROM dishes WHERE id = ?`).get(input.dish_id) as
    | DishRow
    | undefined;
  if (!dish) {
    throw new AppError(404, "DISH_NOT_FOUND", `Dish "${input.dish_id}" was not found.`);
  }

  // Always resolve the dish's authoritative restaurant_id from SQLite (never trust a
  // caller-provided restaurant_id when it is omitted or mismatched for a valid dish_id).
  const resolvedRestaurantId = dish.restaurant_id;

  const cart = ensureUserCart(db, user.id);

  // Removing item via mode="set", quantity=0
  if (mode === "set" && input.quantity === 0) {
    db.transaction(() => {
      db.prepare(`DELETE FROM cart_items WHERE cart_id = ? AND dish_id = ?`).run(
        cart.id,
        dish.id,
      );
      const remaining = (
        db.prepare(`SELECT COUNT(*) AS c FROM cart_items WHERE cart_id = ?`).get(cart.id) as {
          c: number;
        }
      ).c;
      if (remaining === 0) {
        db.prepare(`UPDATE carts SET restaurant_id = NULL, updated_at = ? WHERE id = ?`).run(
          new Date().toISOString(),
          cart.id,
        );
      }
    })();
    return getCartSnapshot(db, user);
  }

  if (input.quantity < 1) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      'quantity must be at least 1 (or 0 when mode is "set" to remove an item).',
    );
  }

  const restaurant = db
    .prepare(`SELECT * FROM restaurants WHERE id = ?`)
    .get(resolvedRestaurantId) as RestaurantRow | undefined;
  if (!restaurant) {
    throw new AppError(
      404,
      "RESTAURANT_NOT_FOUND",
      `Restaurant "${resolvedRestaurantId}" was not found.`,
    );
  }

  // M5 Guardrail 1: closed restaurant hard block
  assertRestaurantOpen(db, restaurant, user, source, toolOrRoute);

  // M5 Guardrail 2: strict diet & allergen hard block
  assertDishSafeForUser(db, dish, user, source, toolOrRoute);

  // Single-restaurant cart invariant
  if (cart.restaurant_id && cart.restaurant_id !== restaurant.id && !replaceCart) {
    const existingCount = (
      db.prepare(`SELECT COUNT(*) AS c FROM cart_items WHERE cart_id = ?`).get(cart.id) as {
        c: number;
      }
    ).c;
    if (existingCount > 0) {
      const currentRest = db
        .prepare(`SELECT id, name FROM restaurants WHERE id = ?`)
        .get(cart.restaurant_id) as { id: string; name: string } | undefined;
      throw new AppError(
        409,
        "MULTI_RESTAURANT_CONFLICT",
        `Your cart already contains items from "${currentRest?.name ?? cart.restaurant_id}" (${cart.restaurant_id}). Pass replace_cart=true to start a new cart from "${restaurant.name}" (${restaurant.id}).`,
        {
          current_restaurant_id: cart.restaurant_id,
          current_restaurant_name: currentRest?.name ?? null,
          new_restaurant_id: restaurant.id,
          new_restaurant_name: restaurant.name,
        },
      );
    }
  }

  const now = new Date().toISOString();
  db.transaction(() => {
    if (cart.restaurant_id && cart.restaurant_id !== restaurant.id && replaceCart) {
      db.prepare(`DELETE FROM cart_items WHERE cart_id = ?`).run(cart.id);
    }

    db.prepare(`UPDATE carts SET restaurant_id = ?, updated_at = ? WHERE id = ?`).run(
      restaurant.id,
      now,
      cart.id,
    );

    const existingItem = db
      .prepare(`SELECT id, quantity FROM cart_items WHERE cart_id = ? AND dish_id = ?`)
      .get(cart.id, dish.id) as { id: string; quantity: number } | undefined;

    const nextQty =
      existingItem && mode === "increment"
        ? Math.min(50, existingItem.quantity + input.quantity)
        : Math.min(50, input.quantity);

    if (existingItem) {
      db.prepare(`
        UPDATE cart_items
        SET quantity = ?, unit_price = ?, updated_at = ?
        WHERE id = ?
      `).run(nextQty, dish.price, now, existingItem.id);
    } else {
      db.prepare(`
        INSERT INTO cart_items (id, cart_id, dish_id, quantity, unit_price, added_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(makeId("ci", 10), cart.id, dish.id, nextQty, dish.price, now, now);
    }
  })();

  return getCartSnapshot(db, user);
}

export function clearCart(db: SqliteDb, user: SafeUser): CartSnapshot {
  const cart = ensureUserCart(db, user.id);
  db.transaction(() => {
    db.prepare(`DELETE FROM cart_items WHERE cart_id = ?`).run(cart.id);
    db.prepare(`UPDATE carts SET restaurant_id = NULL, updated_at = ? WHERE id = ?`).run(
      new Date().toISOString(),
      cart.id,
    );
    invalidateOpenPreviews(db, user.id);
  })();
  return getCartSnapshot(db, user);
}
