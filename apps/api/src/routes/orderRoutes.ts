import { Router } from "express";
import { PlaceOrderInputSchema } from "@twiggy/shared";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { AppError } from "../lib/errors.js";
import { requireAuth } from "../middleware/auth.js";
import {
  cancelOrder,
  listOrders,
  placeOrder,
  previewOrder,
  trackOrder,
} from "../services/orderService.js";
import { orderEvents, type OrderStatusEventPayload } from "../services/simulator.js";

const CancelBodySchema = z.object({
  reason: z.string().max(200).optional(),
});

export const orderRouter = Router();

orderRouter.post("/orders/preview", requireAuth, (req, res, next) => {
  try {
    const preview = previewOrder(getDb(), req.user!, "REST", "POST /api/orders/preview");
    res.status(200).json(preview);
  } catch (err) {
    next(err);
  }
});

orderRouter.post("/orders", requireAuth, (req, res, next) => {
  try {
    const parsed = PlaceOrderInputSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid place order payload.", {
        issues: parsed.error.issues,
      });
    }
    const order = placeOrder(getDb(), req.user!, parsed.data, "REST", "POST /api/orders");
    res.status(201).json(order);
  } catch (err) {
    next(err);
  }
});

orderRouter.get("/orders", requireAuth, (req, res, next) => {
  try {
    res.json({ orders: listOrders(getDb(), req.user!) });
  } catch (err) {
    next(err);
  }
});

orderRouter.get("/orders/:id", requireAuth, (req, res, next) => {
  try {
    res.json(trackOrder(getDb(), req.user!, req.params.id));
  } catch (err) {
    next(err);
  }
});

orderRouter.post("/orders/:id/cancel", requireAuth, (req, res, next) => {
  try {
    const parsed = CancelBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid cancel payload.", {
        issues: parsed.error.issues,
      });
    }
    const result = cancelOrder(
      getDb(),
      req.user!,
      req.params.id,
      parsed.data.reason,
      "REST",
      "POST /api/orders/:id/cancel",
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

orderRouter.get("/orders/:id/stream", requireAuth, (req, res, next) => {
  try {
    const orderId = req.params.id;
    const initial = trackOrder(getDb(), req.user!, orderId);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    const writeEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    // Replay current state and timeline immediately
    writeEvent("snapshot", initial);

    if (initial.status === "DELIVERED" || initial.status === "CANCELLED") {
      writeEvent("done", { order_id: orderId, status: initial.status });
      res.end();
      return;
    }

    const onStatus = (evt: OrderStatusEventPayload) => {
      if (evt.user_id !== req.user!.id) return;
      writeEvent("status", evt);
      if (evt.status === "DELIVERED" || evt.status === "CANCELLED") {
        writeEvent("done", { order_id: orderId, status: evt.status });
        cleanup();
        res.end();
      }
    };

    const heartbeat = setInterval(() => {
      res.write(": ping\n\n");
    }, 15000);

    const cleanup = () => {
      clearInterval(heartbeat);
      orderEvents.off(`order:${orderId}`, onStatus);
    };

    orderEvents.on(`order:${orderId}`, onStatus);
    req.on("close", cleanup);
  } catch (err) {
    next(err);
  }
});
