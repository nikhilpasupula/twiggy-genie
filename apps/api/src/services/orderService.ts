import {
  CANCELLABLE_STATUSES,
  HIGH_VALUE_THRESHOLD_INR,
  STATUS_MESSAGES,
  sanitizeUntrustedText,
  type OrderStatus,
} from "@twiggy/shared";
import { config } from "../config.js";
import type { SqliteDb } from "../db/index.js";
import {
  parseJsonArray,
  type DishRow,
  type OrderPreviewRow,
  type OrderRow,
  type OrderStatusEventRow,
  type RestaurantRow,
  type SafeUser,
} from "../db/types.js";
import {
  assertDishSafeForUser,
  assertRestaurantOpen,
  logGuardrailEvent,
  type AuditSource,
} from "../guardrails/index.js";
import { computeCartHash, makeConfirmationId, makeId } from "../lib/crypto.js";
import { AppError } from "../lib/errors.js";
import { ensureUserCart, getCartSnapshot, type CartSnapshot } from "./cartService.js";
import { advanceOrderStatus, orderEvents } from "./simulator.js";

export interface PreviewOrderResponse {
  confirmation_id: string;
  expires_at: string;
  ttl_seconds: number;
  cart_summary: CartSnapshot;
  requires_high_value_confirmation: boolean;
  high_value_prompt?: string;
  budget_warning?: string;
  next_step: string;
}

export function previewOrder(
  db: SqliteDb,
  user: SafeUser,
  source: AuditSource,
  toolOrRoute: string,
): PreviewOrderResponse {
  const cart = ensureUserCart(db, user.id);
  const cartRows = db
    .prepare(`SELECT dish_id, quantity FROM cart_items WHERE cart_id = ?`)
    .all(cart.id) as Array<{ dish_id: string; quantity: number }>;

  if (cartRows.length === 0 || !cart.restaurant_id) {
    throw new AppError(400, "EMPTY_CART", "Your cart is empty. Add at least one dish before previewing.");
  }

  const restaurant = db
    .prepare(`SELECT * FROM restaurants WHERE id = ?`)
    .get(cart.restaurant_id) as RestaurantRow | undefined;
  if (!restaurant) {
    throw new AppError(404, "RESTAURANT_NOT_FOUND", `Restaurant "${cart.restaurant_id}" was not found.`);
  }

  // Re-validate open status and every item against strict diet & allergen rules
  assertRestaurantOpen(db, restaurant, user, source, toolOrRoute);
  for (const item of cartRows) {
    const dish = db.prepare(`SELECT * FROM dishes WHERE id = ?`).get(item.dish_id) as DishRow | undefined;
    if (!dish) {
      throw new AppError(404, "DISH_NOT_FOUND", `Dish "${item.dish_id}" is no longer available.`);
    }
    assertDishSafeForUser(db, dish, user, source, toolOrRoute);
  }

  const snapshot = getCartSnapshot(db, user);
  const cartHash = computeCartHash({
    user_id: user.id,
    restaurant_id: restaurant.id,
    delivery_address: user.address,
    delivery_lat: user.lat,
    delivery_lng: user.lng,
    items: snapshot.items.map((i) => ({
      dish_id: i.dish_id,
      quantity: i.quantity,
      unit_price: i.unit_price,
    })),
  });

  const confirmationId = makeConfirmationId();
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + config.previewTtlSeconds * 1000);
  const requiresHighValue = snapshot.total > config.highValueThresholdInr;
  const exceedsBudget = snapshot.exceeds_user_budget;

  db.prepare(`
    INSERT INTO order_previews (
      confirmation_id, user_id, cart_id, restaurant_id, cart_hash,
      items_snapshot, subtotal, delivery_fee, taxes, total,
      distance_km, prep_minutes, travel_minutes, eta_minutes,
      delivery_address, delivery_lat, delivery_lng,
      requires_high_value_confirm, exceeds_user_budget,
      expires_at, consumed_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `).run(
    confirmationId,
    user.id,
    cart.id,
    restaurant.id,
    cartHash,
    JSON.stringify(snapshot.items),
    snapshot.subtotal,
    snapshot.delivery_fee,
    snapshot.taxes,
    snapshot.total,
    snapshot.restaurant?.distance_km ?? 0,
    snapshot.prep_minutes,
    snapshot.travel_minutes,
    snapshot.eta_minutes ?? snapshot.travel_minutes,
    user.address,
    user.lat,
    user.lng,
    requiresHighValue ? 1 : 0,
    exceedsBudget ? 1 : 0,
    expiresAt.toISOString(),
    createdAt.toISOString(),
  );

  const highValuePrompt = requiresHighValue
    ? `High-value order alert: this order totals ₹${snapshot.total} (above ₹${HIGH_VALUE_THRESHOLD_INR}). Ask the user for an explicit second confirmation before calling place_order with confirm_high_value=true.`
    : undefined;

  const budgetWarning =
    exceedsBudget && user.budget !== null
      ? `Order total ₹${snapshot.total} exceeds your saved budget preference of ₹${user.budget}.`
      : undefined;

  const nextStep = requiresHighValue
    ? `Show the itemized total (₹${snapshot.total}), ETA (${snapshot.eta_minutes} min), and delivery address ("${user.address}"). Obtain explicit confirmation, then call place_order({ confirmation_id: "${confirmationId}", confirm_high_value: true }).`
    : `Show the itemized total (₹${snapshot.total}), ETA (${snapshot.eta_minutes} min), and delivery address ("${user.address}"). After explicit user confirmation, call place_order({ confirmation_id: "${confirmationId}" }).`;

  return {
    confirmation_id: confirmationId,
    expires_at: expiresAt.toISOString(),
    ttl_seconds: config.previewTtlSeconds,
    cart_summary: snapshot,
    requires_high_value_confirmation: requiresHighValue,
    ...(highValuePrompt ? { high_value_prompt: highValuePrompt } : {}),
    ...(budgetWarning ? { budget_warning: budgetWarning } : {}),
    next_step: nextStep,
  };
}

export function placeOrder(
  db: SqliteDb,
  user: SafeUser,
  input: { confirmation_id: string; confirm_high_value?: boolean },
  source: AuditSource,
  toolOrRoute: string,
) {
  const confirmationId = input.confirmation_id?.trim();
  if (!confirmationId) {
    logGuardrailEvent(db, {
      userId: user.id,
      source,
      toolOrRoute,
      code: "CONFIRMATION_REQUIRED",
    });
    throw new AppError(
      400,
      "CONFIRMATION_REQUIRED",
      "A valid confirmation_id from preview_order is required before placing an order.",
    );
  }

  const confirmHighValue = input.confirm_high_value === true;

  const placeTx = db.transaction(() => {
    const preview = db
      .prepare(`SELECT * FROM order_previews WHERE confirmation_id = ? AND user_id = ?`)
      .get(confirmationId, user.id) as OrderPreviewRow | undefined;

    if (!preview) {
      logGuardrailEvent(db, {
        userId: user.id,
        source,
        toolOrRoute,
        code: "INVALID_CONFIRMATION",
        entityId: confirmationId,
      });
      throw new AppError(
        400,
        "INVALID_CONFIRMATION",
        "Invalid or unrecognized confirmation_id for this user.",
      );
    }

    if (preview.consumed_at !== null) {
      logGuardrailEvent(db, {
        userId: user.id,
        source,
        toolOrRoute,
        code: "CONFIRMATION_ALREADY_USED",
        entityId: confirmationId,
      });
      throw new AppError(
        409,
        "CONFIRMATION_ALREADY_USED",
        "This confirmation_id has already been used. Call preview_order again to place a new order.",
      );
    }

    const nowMs = Date.now();
    if (nowMs > Date.parse(preview.expires_at)) {
      logGuardrailEvent(db, {
        userId: user.id,
        source,
        toolOrRoute,
        code: "CONFIRMATION_EXPIRED",
        entityId: confirmationId,
      });
      throw new AppError(
        400,
        "CONFIRMATION_EXPIRED",
        "This confirmation_id has expired. Please call preview_order again.",
      );
    }

    // Reload live cart & restaurant & dishes and recompute cart hash
    const cart = ensureUserCart(db, user.id);
    const liveCartRows = db
      .prepare(`
        SELECT ci.dish_id, ci.quantity, d.price, d.restaurant_id
        FROM cart_items ci
        JOIN dishes d ON d.id = ci.dish_id
        WHERE ci.cart_id = ?
      `)
      .all(cart.id) as Array<{
      dish_id: string;
      quantity: number;
      price: number;
      restaurant_id: string;
    }>;

    if (liveCartRows.length === 0 || !cart.restaurant_id) {
      throw new AppError(
        400,
        "CART_MODIFIED_AFTER_PREVIEW",
        "Cart is empty or was modified after preview. Please call preview_order again.",
      );
    }

    const liveHash = computeCartHash({
      user_id: user.id,
      restaurant_id: cart.restaurant_id,
      delivery_address: user.address,
      delivery_lat: user.lat,
      delivery_lng: user.lng,
      items: liveCartRows.map((i) => ({
        dish_id: i.dish_id,
        quantity: i.quantity,
        unit_price: i.price,
      })),
    });

    if (liveHash !== preview.cart_hash) {
      logGuardrailEvent(db, {
        userId: user.id,
        source,
        toolOrRoute,
        code: "CART_MODIFIED_AFTER_PREVIEW",
        entityId: confirmationId,
      });
      throw new AppError(
        409,
        "CART_MODIFIED_AFTER_PREVIEW",
        "Cart items, prices, or delivery address changed after preview_order. Call preview_order again.",
      );
    }

    const restaurant = db
      .prepare(`SELECT * FROM restaurants WHERE id = ?`)
      .get(preview.restaurant_id) as RestaurantRow | undefined;
    if (!restaurant) {
      throw new AppError(
        404,
        "RESTAURANT_NOT_FOUND",
        `Restaurant "${preview.restaurant_id}" was not found.`,
      );
    }

    // Re-check closed status and dish safety inside the transaction
    assertRestaurantOpen(db, restaurant, user, source, toolOrRoute);
    for (const item of liveCartRows) {
      const dish = db.prepare(`SELECT * FROM dishes WHERE id = ?`).get(item.dish_id) as
        | DishRow
        | undefined;
      if (!dish) {
        throw new AppError(404, "DISH_NOT_FOUND", `Dish "${item.dish_id}" no longer exists.`);
      }
      assertDishSafeForUser(db, dish, user, source, toolOrRoute);
    }

    // High-value (> ₹2,000) double-confirmation gate — do NOT consume confirmation_id!
    if (preview.total > config.highValueThresholdInr && !confirmHighValue) {
      logGuardrailEvent(db, {
        userId: user.id,
        source,
        toolOrRoute,
        code: "HIGH_VALUE_CONFIRMATION_REQUIRED",
        entityId: confirmationId,
        details: { total: preview.total, threshold: config.highValueThresholdInr },
      });
      throw new AppError(
        400,
        "HIGH_VALUE_CONFIRMATION_REQUIRED",
        `Order total is ₹${preview.total}, which exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Ask the user for explicit second confirmation and call place_order with confirm_high_value=true.`,
        {
          confirmation_id: confirmationId,
          total: preview.total,
          threshold: config.highValueThresholdInr,
        },
      );
    }

    const nowIso = new Date(nowMs).toISOString();
    const orderId = makeId("ord", 9);

    db.prepare(`
      UPDATE order_previews
      SET consumed_at = ?
      WHERE confirmation_id = ? AND consumed_at IS NULL
    `).run(nowIso, confirmationId);

    db.prepare(`
      INSERT INTO orders (
        id, user_id, restaurant_id, confirmation_id, status,
        items_snapshot, subtotal, delivery_fee, taxes, total,
        distance_km, prep_minutes, travel_minutes, eta_minutes,
        delivery_address, delivery_lat, delivery_lng,
        high_value_confirmed, cancel_reason,
        placed_at, updated_at
      ) VALUES (?, ?, ?, ?, 'PLACED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
    `).run(
      orderId,
      user.id,
      preview.restaurant_id,
      confirmationId,
      preview.items_snapshot,
      preview.subtotal,
      preview.delivery_fee,
      preview.taxes,
      preview.total,
      preview.distance_km,
      preview.prep_minutes,
      preview.travel_minutes,
      preview.eta_minutes,
      preview.delivery_address, // strictly copied from users.address in preview
      preview.delivery_lat,
      preview.delivery_lng,
      confirmHighValue && preview.total > config.highValueThresholdInr ? 1 : 0,
      nowIso,
      nowIso,
    );

    db.prepare(`
      INSERT INTO order_status_events (order_id, status, message, emitted_at)
      VALUES (?, 'PLACED', ?, ?)
    `).run(orderId, STATUS_MESSAGES.PLACED, nowIso);

    // Clear active cart & invalidate any other unconsumed previews
    db.prepare(`DELETE FROM cart_items WHERE cart_id = ?`).run(cart.id);
    db.prepare(`UPDATE carts SET restaurant_id = NULL, updated_at = ? WHERE id = ?`).run(
      nowIso,
      cart.id,
    );
    db.prepare(`
      UPDATE order_previews
      SET expires_at = ?
      WHERE user_id = ? AND consumed_at IS NULL
    `).run(new Date(nowMs - 1000).toISOString(), user.id);

    const items = parseJsonArray<{
      dish_id: string;
      name: string;
      quantity: number;
      unit_price: number;
      line_total: number;
    }>(preview.items_snapshot).map((i) => ({
      dish_id: i.dish_id,
      name: i.name,
      quantity: i.quantity,
      unit_price: i.unit_price,
      line_total: i.line_total,
    }));

    return {
      order_id: orderId,
      status: "PLACED" as OrderStatus,
      restaurant: {
        id: restaurant.id,
        name: sanitizeUntrustedText(restaurant.name, "name").sanitized,
      },
      items,
      subtotal: preview.subtotal,
      delivery_fee: preview.delivery_fee,
      taxes: preview.taxes,
      total: preview.total,
      eta_minutes: preview.eta_minutes,
      delivery_address: preview.delivery_address,
      placed_at: nowIso,
      stream_url: `/api/orders/${orderId}/stream`,
    };
  });

  const result = placeTx.immediate();

  orderEvents.emit(`order:${result.order_id}`, {
    order_id: result.order_id,
    user_id: user.id,
    status: "PLACED",
    message: STATUS_MESSAGES.PLACED,
    emitted_at: result.placed_at,
  });

  return result;
}

export function trackOrder(db: SqliteDb, user: SafeUser, orderId: string) {
  const existing = db
    .prepare(`SELECT id FROM orders WHERE id = ? AND user_id = ?`)
    .get(orderId, user.id) as { id: string } | undefined;
  if (!existing) {
    throw new AppError(404, "ORDER_NOT_FOUND", `Order "${orderId}" was not found.`);
  }

  // Catch up simulated lifecycle deterministically on read
  advanceOrderStatus(db, orderId);

  const order = db
    .prepare(`SELECT * FROM orders WHERE id = ? AND user_id = ?`)
    .get(orderId, user.id) as OrderRow;

  const restaurant = db
    .prepare(`SELECT id, name, city FROM restaurants WHERE id = ?`)
    .get(order.restaurant_id) as { id: string; name: string; city: string } | undefined;

  const timeline = db
    .prepare(`
      SELECT status, message, emitted_at
      FROM order_status_events
      WHERE order_id = ?
      ORDER BY id ASC
    `)
    .all(orderId) as Array<Pick<OrderStatusEventRow, "status" | "message" | "emitted_at">>;

  const elapsedMinutes = Math.max(0, (Date.now() - Date.parse(order.placed_at)) / 60000);
  const remainingEta =
    order.status === "DELIVERED" || order.status === "CANCELLED"
      ? 0
      : Math.max(1, Math.round(order.eta_minutes - elapsedMinutes));

  return {
    order_id: order.id,
    status: order.status,
    restaurant: {
      id: order.restaurant_id,
      name: restaurant ? sanitizeUntrustedText(restaurant.name, "name").sanitized : order.restaurant_id,
      city: restaurant?.city ?? user.city,
    },
    items: parseJsonArray(order.items_snapshot),
    subtotal: order.subtotal,
    delivery_fee: order.delivery_fee,
    taxes: order.taxes,
    total: order.total,
    eta_minutes: order.eta_minutes,
    remaining_eta_minutes: remainingEta,
    delivery_address: order.delivery_address,
    placed_at: order.placed_at,
    cancelled_at: order.cancelled_at,
    cancel_reason: order.cancel_reason,
    can_cancel: CANCELLABLE_STATUSES.includes(order.status),
    timeline,
    stream_url: `/api/orders/${order.id}/stream`,
  };
}

export function listOrders(db: SqliteDb, user: SafeUser) {
  const rows = db
    .prepare(`SELECT id FROM orders WHERE user_id = ? ORDER BY placed_at DESC LIMIT 50`)
    .all(user.id) as Array<{ id: string }>;
  return rows.map((r) => trackOrder(db, user, r.id));
}

export function cancelOrder(
  db: SqliteDb,
  user: SafeUser,
  orderId: string,
  reason: string | undefined,
  source: AuditSource,
  toolOrRoute: string,
) {
  const existing = db
    .prepare(`SELECT * FROM orders WHERE id = ? AND user_id = ?`)
    .get(orderId, user.id) as OrderRow | undefined;
  if (!existing) {
    throw new AppError(404, "ORDER_NOT_FOUND", `Order "${orderId}" was not found.`);
  }

  // Advance status first so cancellation respects real elapsed stage
  advanceOrderStatus(db, orderId);

  const cancelTx = db.transaction(() => {
    const order = db
      .prepare(`SELECT * FROM orders WHERE id = ? AND user_id = ?`)
      .get(orderId, user.id) as OrderRow;

    if (!CANCELLABLE_STATUSES.includes(order.status)) {
      logGuardrailEvent(db, {
        userId: user.id,
        source,
        toolOrRoute,
        code: "ORDER_CANNOT_CANCEL",
        entityId: orderId,
        details: { current_status: order.status },
      });
      throw new AppError(
        409,
        "ORDER_CANNOT_CANCEL",
        `Order "${orderId}" cannot be cancelled because it is already in "${order.status}" status.`,
        { order_id: orderId, current_status: order.status },
      );
    }

    const nowIso = new Date().toISOString();
    const finalReason = reason?.trim() || "Cancelled by user";
    const message = `Order cancelled: ${finalReason}`;

    db.prepare(`
      UPDATE orders
      SET status = 'CANCELLED', cancel_reason = ?, cancelled_at = ?, updated_at = ?
      WHERE id = ? AND status IN ('PLACED','ACCEPTED')
    `).run(finalReason, nowIso, nowIso, orderId);

    db.prepare(`
      INSERT INTO order_status_events (order_id, status, message, emitted_at)
      VALUES (?, 'CANCELLED', ?, ?)
    `).run(orderId, message, nowIso);

    return {
      order_id: orderId,
      status: "CANCELLED" as OrderStatus,
      cancelled_at: nowIso,
      reason: finalReason,
      message,
    };
  });

  const result = cancelTx.immediate();

  orderEvents.emit(`order:${result.order_id}`, {
    order_id: result.order_id,
    user_id: user.id,
    status: "CANCELLED",
    message: result.message,
    emitted_at: result.cancelled_at,
  });

  return {
    order_id: result.order_id,
    status: result.status,
    cancelled_at: result.cancelled_at,
    reason: result.reason,
  };
}
