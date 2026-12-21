import { EventEmitter } from "node:events";
import { ORDER_PROGRESSION, STATUS_MESSAGES, type OrderStatus } from "@twiggy/shared";
import { config } from "../config.js";
import type { SqliteDb } from "../db/index.js";
import type { OrderRow } from "../db/types.js";

export interface OrderStatusEventPayload {
  order_id: string;
  user_id: string;
  status: OrderStatus;
  message: string;
  emitted_at: string;
}

export const orderEvents = new EventEmitter();
orderEvents.setMaxListeners(200);

const STAGE_TIMESTAMP_COLUMN: Partial<Record<OrderStatus, string>> = {
  ACCEPTED: "accepted_at",
  PREPARING: "preparing_at",
  OUT_FOR_DELIVERY: "out_for_delivery_at",
  DELIVERED: "delivered_at",
};

/**
 * Crash-safe simulator advancement for a single order.
 * Computes the expected lifecycle stage from `(now - placed_at) / stageSeconds`,
 * emitting every intermediate status event atomically without skipping stages.
 */
export function advanceOrderStatus(
  db: SqliteDb,
  orderId: string,
  stageSeconds: number = config.simStageSeconds,
  nowMs: number = Date.now(),
): OrderStatusEventPayload[] {
  const row = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId) as OrderRow | undefined;
  if (!row || row.status === "DELIVERED" || row.status === "CANCELLED") {
    return [];
  }

  const placedMs = Date.parse(row.placed_at);
  if (!Number.isFinite(placedMs)) return [];

  const currentIdx = ORDER_PROGRESSION.indexOf(row.status);
  if (currentIdx < 0) return [];

  const elapsedSeconds = Math.max(0, (nowMs - placedMs) / 1000);
  const targetIdx = Math.min(
    ORDER_PROGRESSION.length - 1,
    Math.floor(elapsedSeconds / Math.max(0.1, stageSeconds)),
  );

  if (targetIdx <= currentIdx) return [];

  const emitted: OrderStatusEventPayload[] = [];
  const tx = db.transaction(() => {
    let prevStatus: OrderStatus = row.status;
    for (let idx = currentIdx + 1; idx <= targetIdx; idx++) {
      const nextStatus = ORDER_PROGRESSION[idx];
      const tsCol = STAGE_TIMESTAMP_COLUMN[nextStatus];
      const emittedAt = new Date(
        Math.min(nowMs, placedMs + idx * Math.max(0.1, stageSeconds) * 1000),
      ).toISOString();

      const updateRes = tsCol
        ? db
            .prepare(`
              UPDATE orders
              SET status = ?, ${tsCol} = ?, updated_at = ?
              WHERE id = ? AND status = ?
            `)
            .run(nextStatus, emittedAt, emittedAt, orderId, prevStatus)
        : db
            .prepare(`
              UPDATE orders
              SET status = ?, updated_at = ?
              WHERE id = ? AND status = ?
            `)
            .run(nextStatus, emittedAt, orderId, prevStatus);

      if (updateRes.changes === 0) break;

      const message = STATUS_MESSAGES[nextStatus];
      db.prepare(`
        INSERT INTO order_status_events (order_id, status, message, emitted_at)
        VALUES (?, ?, ?, ?)
      `).run(orderId, nextStatus, message, emittedAt);

      emitted.push({
        order_id: orderId,
        user_id: row.user_id,
        status: nextStatus,
        message,
        emitted_at: emittedAt,
      });
      prevStatus = nextStatus;
    }
  });

  tx();

  for (const evt of emitted) {
    orderEvents.emit(`order:${evt.order_id}`, evt);
    orderEvents.emit("status", evt);
  }
  return emitted;
}

export function advanceAllActiveOrders(
  db: SqliteDb,
  stageSeconds: number = config.simStageSeconds,
  nowMs: number = Date.now(),
): number {
  const activeIds = db
    .prepare(`SELECT id FROM orders WHERE status NOT IN ('DELIVERED','CANCELLED')`)
    .all() as Array<{ id: string }>;

  let count = 0;
  for (const { id } of activeIds) {
    count += advanceOrderStatus(db, id, stageSeconds, nowMs).length;
  }
  return count;
}

let sweepTimer: NodeJS.Timeout | null = null;

export function startOrderSimulator(db: SqliteDb): void {
  if (sweepTimer) return;
  sweepTimer = setInterval(() => {
    try {
      advanceAllActiveOrders(db);
    } catch (err) {
      console.error("[simulator] sweep error:", err);
    }
  }, config.simSweepMs);
  sweepTimer.unref();
}

export function stopOrderSimulator(): void {
  if (sweepTimer) {
    clearInterval(sweepTimer);
    sweepTimer = null;
  }
}
