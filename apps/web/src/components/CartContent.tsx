"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Receipt,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { CartSnapshot, PreviewOrderResponse, UserProfile } from "@/lib/types";
import { FoodVisual } from "./FoodVisual";
import { SpiceIndicator, VegIndicator } from "./VegBadge";

export function CartContent({
  user,
  cart,
  cartBusyDishId,
  preview,
  previewBusy,
  placingOrder,
  onUpdateCartQty,
  onClearCart,
  onRequestDirectPreview,
  onConfirmDirectOrder,
  onCancelPreview,
  onRequestPreviewInChat,
  onExploreDishes,
}: {
  user: UserProfile | null;
  cart: CartSnapshot | null;
  cartBusyDishId: string | null;
  preview: PreviewOrderResponse | null;
  previewBusy: boolean;
  placingOrder: boolean;
  onUpdateCartQty: (dishId: string, quantity: number) => void;
  onClearCart: () => void;
  onRequestDirectPreview: () => void;
  onConfirmDirectOrder: (confirmationId: string, confirmHighValue: boolean) => void;
  onCancelPreview: () => void;
  onRequestPreviewInChat: () => void;
  onExploreDishes?: () => void;
}) {
  const [highValueChecked, setHighValueChecked] = useState(false);

  if (!cart || cart.empty || !cart.restaurant) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center py-12 px-5 space-y-3">
        <div className="w-16 h-16 rounded-3xl bg-saffron-50 border border-orange-100 text-saffron-400 flex items-center justify-center">
          <ShoppingBag className="w-7 h-7" />
        </div>
        <div>
          <div className="text-sm font-extrabold text-charcoal">Your cart is empty</div>
          <p className="text-xs text-stone-500 mt-1 max-w-[240px]">
            Browse dishes or ask Genie for spicy veg bowls, Jain lunch, or biryani — items appear here live!
          </p>
        </div>
        {onExploreDishes && (
          <button
            type="button"
            onClick={onExploreDishes}
            className="px-4 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-xs font-extrabold shadow-glow transition-all"
          >
            Explore Food
          </button>
        )}
      </div>
    );
  }

  const budget = user?.budget ?? null;
  const budgetPct = budget ? Math.min(100, Math.round((cart.total / budget) * 100)) : 0;

  return (
    <div className="space-y-4">
      {/* Restaurant header */}
      <div className="rounded-2xl border border-orange-100 bg-cream/70 p-3.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-extrabold text-charcoal truncate">
            {cart.restaurant.name}
          </div>
          <div className="text-[11px] text-stone-500 flex items-center gap-1.5 mt-0.5 flex-wrap">
            <span>{cart.restaurant.city}</span>
            <span>•</span>
            <span>{cart.restaurant.distance_km} km</span>
            <span>•</span>
            <span className="font-bold text-charcoal">{cart.eta_minutes} min ETA</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClearCart}
          className="text-stone-400 hover:text-rose-600 p-1.5 rounded-xl hover:bg-rose-50 transition-colors"
          title="Clear cart"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* High value warning */}
      {cart.requires_high_value_confirmation && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-950">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-extrabold">Above ₹2,000 Threshold</div>
            <div className="text-[11px] text-amber-900/90">
              Requires explicit double confirmation before placing the order.
            </div>
          </div>
        </div>
      )}

      {/* Items list keyed strictly by dish_id */}
      <div className="space-y-2.5">
        {cart.items.map((item) => {
          const busy = cartBusyDishId === item.dish_id;
          return (
            <div
              key={item.dish_id}
              className="rounded-2xl border border-orange-100 bg-white p-3 space-y-2 shadow-soft"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-orange-100">
                  <FoodVisual name={item.name} className="w-full h-full" />
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <VegIndicator
                        vegType={item.veg_type}
                        jainFriendly={item.jain_friendly}
                        size="xs"
                      />
                      <span className="text-xs font-extrabold text-charcoal truncate">
                        {item.name}
                      </span>
                    </div>
                    <span className="text-xs font-extrabold text-charcoal shrink-0">
                      ₹{item.line_total}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[10px] text-stone-400 flex-wrap">
                    <span className="font-mono bg-cream border border-orange-100 px-1.5 py-0.5 rounded text-stone-600">
                      {item.dish_id}
                    </span>
                    <SpiceIndicator level={item.spice_level} />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-stone-500 font-semibold">
                      ₹{item.unit_price} each
                    </span>

                    <div className="inline-flex items-center rounded-xl border border-saffron-200 bg-saffron-50/80 overflow-hidden">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateCartQty(item.dish_id, item.quantity - 1)}
                        className="w-7 h-7 flex items-center justify-center text-saffron-700 hover:bg-saffron-100 disabled:opacity-40 transition-colors"
                        aria-label={`Decrease ${item.name}`}
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-7 text-center text-xs font-extrabold text-saffron-800">
                        {busy ? <Loader2 className="w-3 h-3 animate-spin mx-auto" /> : item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateCartQty(item.dish_id, item.quantity + 1)}
                        className="w-7 h-7 flex items-center justify-center text-saffron-700 hover:bg-saffron-100 disabled:opacity-40 transition-colors"
                        aria-label={`Increase ${item.name}`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {!item.safe_for_user && (
                <div className="text-[10.5px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.blocked_reasons.join(", ")}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Budget progress bar */}
      {budget !== null && (
        <div className="rounded-2xl border border-orange-100 bg-cream/60 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-stone-600">Saved Budget</span>
            <span
              className={`font-extrabold ${
                cart.exceeds_user_budget ? "text-rose-600" : "text-fresh-700"
              }`}
            >
              ₹{cart.total} / ₹{budget}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-orange-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                cart.exceeds_user_budget
                  ? "bg-rose-500"
                  : budgetPct >= 80
                    ? "bg-amber-500"
                    : "bg-fresh-600"
              }`}
              style={{ width: `${budgetPct}%` }}
            />
          </div>
          {cart.exceeds_user_budget ? (
            <div className="text-[10.5px] font-semibold text-rose-600">
              ₹{cart.total - budget} above your soft budget preference
            </div>
          ) : (
            <div className="text-[10.5px] font-semibold text-fresh-700">
              ₹{Math.max(0, budget - cart.total)} remaining in your budget
            </div>
          )}
        </div>
      )}

      {/* Bill breakdown */}
      <div className="rounded-2xl border border-orange-100 bg-white p-3.5 space-y-2 shadow-soft">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
          Bill Details
        </div>
        <div className="space-y-1.5 text-xs text-stone-600">
          <div className="flex justify-between">
            <span>Item Subtotal</span>
            <span className="font-bold text-charcoal">₹{cart.subtotal}</span>
          </div>
          <div className="flex justify-between">
            <span>Delivery Fee ({cart.restaurant.distance_km} km)</span>
            <span className="font-bold text-charcoal">₹{cart.delivery_fee}</span>
          </div>
          <div className="flex justify-between">
            <span>Taxes &amp; Charges (5% GST)</span>
            <span className="font-bold text-charcoal">₹{cart.taxes}</span>
          </div>
          <div className="flex justify-between text-sm font-extrabold text-charcoal pt-2 border-t border-stone-200">
            <span>To Pay</span>
            <span>₹{cart.total.toLocaleString("en-IN")}</span>
          </div>
        </div>
        <div className="flex items-start gap-1.5 pt-2 border-t border-dashed border-stone-200 text-[10.5px] text-stone-500">
          <MapPin className="w-3.5 h-3.5 text-saffron-500 shrink-0 mt-0.5" />
          <span className="leading-snug">
            <strong className="text-charcoal">{cart.delivery_address}</strong> (locked profile)
          </span>
        </div>
      </div>

      {/* Two-phase Preview -> Confirm Checkout */}
      {preview ? (
        <div className="rounded-2xl border-2 border-fresh-500/40 bg-fresh-50/50 p-3.5 space-y-3 animate-fade-in-up">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-fresh-800">
              <Receipt className="w-4 h-4 text-fresh-600" />
              Order Preview Ready
            </div>
            <button
              type="button"
              onClick={() => {
                setHighValueChecked(false);
                onCancelPreview();
              }}
              className="text-[11px] font-bold text-stone-500 hover:text-charcoal"
            >
              Cancel
            </button>
          </div>
          <div className="text-[11px] text-stone-600">
            Confirm ID:{" "}
            <code className="font-mono text-charcoal bg-white px-1.5 py-0.5 rounded border border-fresh-100">
              {preview.confirmation_id.slice(0, 14)}…
            </code>
          </div>

          {preview.requires_high_value_confirmation && (
            <label className="flex items-start gap-2 rounded-xl bg-amber-100/90 border border-amber-300 p-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={highValueChecked}
                onChange={(e) => setHighValueChecked(e.target.checked)}
                className="mt-0.5 accent-amber-600"
              />
              <span className="text-[11px] font-bold text-amber-950 leading-snug">
                I explicitly confirm placing this high-value order of ₹
                {preview.cart_summary.total.toLocaleString("en-IN")} (&gt; ₹2,000).
              </span>
            </label>
          )}

          <button
            type="button"
            disabled={
              placingOrder || (preview.requires_high_value_confirmation && !highValueChecked)
            }
            onClick={() =>
              onConfirmDirectOrder(
                preview.confirmation_id,
                preview.requires_high_value_confirmation && highValueChecked,
              )
            }
            className="w-full py-3 rounded-xl bg-fresh-600 hover:bg-fresh-700 text-white font-extrabold text-sm shadow-glow-green inline-flex items-center justify-center gap-2 transition-all disabled:opacity-50"
          >
            {placingOrder ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            Confirm &amp; Place Order · ₹{preview.cart_summary.total.toLocaleString("en-IN")}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <button
            type="button"
            disabled={previewBusy}
            onClick={() => {
              setHighValueChecked(false);
              onRequestDirectPreview();
            }}
            className="w-full py-3 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white font-extrabold text-sm shadow-glow inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] disabled:opacity-60"
          >
            {previewBusy && <Loader2 className="w-4 h-4 animate-spin" />}
            Preview &amp; Checkout · ₹{cart.total.toLocaleString("en-IN")}
          </button>
          <button
            type="button"
            onClick={onRequestPreviewInChat}
            className="w-full py-2.5 rounded-xl bg-white hover:bg-cream border border-orange-200 text-charcoal font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-saffron-500" />
            Preview &amp; Confirm in Genie Chat
          </button>
        </div>
      )}
    </div>
  );
}
