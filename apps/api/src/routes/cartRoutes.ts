import { Router } from "express";
import { AddToCartInputSchema, UpdateCartItemInputSchema } from "@twiggy/shared";
import { getDb } from "../db/index.js";
import { AppError } from "../lib/errors.js";
import { requireAuth } from "../middleware/auth.js";
import {
  addOrUpdateCartItem,
  clearCart,
  getCartSnapshot,
} from "../services/cartService.js";

export const cartRouter = Router();

cartRouter.get("/cart", requireAuth, (req, res, next) => {
  try {
    res.json(getCartSnapshot(getDb(), req.user!));
  } catch (err) {
    next(err);
  }
});

cartRouter.post("/cart/items", requireAuth, (req, res, next) => {
  try {
    const parsed = AddToCartInputSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid cart item payload.", {
        issues: parsed.error.issues,
      });
    }
    const cart = addOrUpdateCartItem(getDb(), req.user!, parsed.data, "REST", "POST /api/cart/items");
    res.status(200).json(cart);
  } catch (err) {
    next(err);
  }
});

cartRouter.patch("/cart/items/:dishId", requireAuth, (req, res, next) => {
  try {
    const parsed = UpdateCartItemInputSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid cart quantity payload.", {
        issues: parsed.error.issues,
      });
    }
    const cart = addOrUpdateCartItem(
      getDb(),
      req.user!,
      {
        dish_id: req.params.dishId,
        quantity: parsed.data.quantity,
        mode: "set",
      },
      "REST",
      "PATCH /api/cart/items/:dishId",
    );
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

cartRouter.delete("/cart", requireAuth, (req, res, next) => {
  try {
    res.json(clearCart(getDb(), req.user!));
  } catch (err) {
    next(err);
  }
});
