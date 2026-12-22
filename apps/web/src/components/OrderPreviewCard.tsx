"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Clock, MapPin, Receipt, ShieldAlert, X } from "lucide-react";
import type { PreviewOrderResponse } from "@/lib/types";
import { FoodVisual } from "./FoodVisual";
import { VegIndicator } from "./VegBadge";

export function OrderPreviewCard({
  preview,
  disabled = false,
  alreadyOrdered = false,
  onConfirm,
  onDecline,
}: {
  preview: PreviewOrderResponse;
  disabled?: boolean;
  alreadyOrdered?: boolean;
  onConfirm: (isHighValue: boolean, total: number) => void;
  onDecline: () => void;
}) {
  const { cart_summary: cart, requires_high_value_confirmation: isHighValue } = preview;
  const [nowMs, setNowMs] = useState(() => Date.now());

  const expiresMs = Date.parse(preview.expires_at);
  const remainingSec = Math.max(0, Math.floor((expiresMs - nowMs) / 1000));
  const isExpired = remainingSec <= 0;

  useEffect(() => {
    if (alreadyOrdered || isExpired) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [alreadyOrdered, isExpired]);

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const countdown = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  return (
    <div
      className={`rounded-2xl border shadow-card overflow-hidden animate-fade-in-up ${
        isHighValue ? "border-amber-300 bg-amber-50/35" : "border-saffron-200 bg-white"
      }`}
    >
      {/* Header */}
      <div
        className={`px-4 py-3.5 flex items-center justify-between gap-2 border-b ${
          isHighValue
            ? "bg-gradient-to-r from-amber-50 to-orange-50 border-amber-200"
            : "bg-gradient-to-r from-saffron-50 to-orange-50/60 border-saffron-100"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
              isHighValue ? "bg-amber-500 text-white" : "bg-saffron-500 text-white"
            }`}
          >
            <Receipt className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-charcoal truncate">
              Order Preview · {cart.restaurant?.name}
            </div>
            <div className="text-[11px] text-stone-500 flex items-center gap-2 flex-wrap">
              <span className="font-mono">{preview.confirmation_id.slice(0, 12)}…</span>
              <span>•</span>
              <span className="inline-flex items-center gap-0.5 font-semibold text-stone-700">
                <Clock className="w-3 h-3 text-saffron-500" />
                {cart.eta_minutes} min ETA
              </span>
            </div>
          </div>
        </div>

        {alreadyOrdered ? (
          <span className="px-2.5 py-1 rounded-full bg-fresh-100 text-fresh-800 text-[11px] font-extrabold shrink-0">
            Placed
          </span>
        ) : isExpired ? (
          <span className="px-2.5 py-1 rounded-full bg-stone-200 text-stone-600 text-[11px] font-bold shrink-0">
            Expired
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-saffron-200 text-saffron-700 text-[10.5px] font-extrabold font-mono shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-saffron-500 animate-pulse" />
            {countdown}
          </span>
        )}
      </div>

      {/* High value warning banner (> ₹2,000) */}
      {isHighValue && (
        <div className="mx-4 mt-3.5 px-3.5 py-3 rounded-2xl bg-amber-100/90 border border-amber-300 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-950 leading-snug">
            <div className="font-extrabold">High-Value Double Confirmation Required (&gt; ₹2,000)</div>
            <div className="text-amber-900/90 mt-0.5">
              This order totals <strong>₹{cart.total.toLocaleString("en-IN")}</strong>. Please
              explicitly confirm spending above ₹2,000 before Genie places it.
            </div>
          </div>
        </div>
      )}

      {/* Soft budget warning */}
      {preview.budget_warning && !isHighValue && (
        <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-800 font-semibold">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{preview.budget_warning}</span>
        </div>
      )}

      {/* Items with mini food thumbnails */}
      <div className="px-4 py-3.5 space-y-2.5">
        {cart.items.map((item) => (
          <div key={item.dish_id} className="flex items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 border border-orange-100">
                <FoodVisual name={item.name} className="w-full h-full" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <VegIndicator vegType={item.veg_type} jainFriendly={item.jain_friendly} size="xs" />
                  <span className="font-bold text-charcoal text-xs truncate">{item.name}</span>
                  <span className="text-xs font-semibold text-stone-500 shrink-0">×{item.quantity}</span>
                </div>
                <span className="font-mono text-[9.5px] text-stone-400">{item.dish_id}</span>
              </div>
            </div>
            <span className="font-extrabold text-charcoal text-xs shrink-0">₹{item.line_total}</span>
          </div>
        ))}

        {/* Breakdown */}
        <div className="pt-2.5 mt-2 border-t border-dashed border-stone-200 space-y-1 text-xs text-stone-600">
          <div className="flex justify-between">
            <span>Item Subtotal</span>
            <span className="font-semibold text-charcoal">₹{cart.subtotal}</span>
          </div>
          <div className="flex justify-between">
            <span>Delivery Fee ({cart.restaurant?.distance_km ?? 0} km)</span>
            <span className="font-semibold text-charcoal">₹{cart.delivery_fee}</span>
          </div>
          <div className="flex justify-between">
            <span>Taxes (5% GST)</span>
            <span className="font-semibold text-charcoal">₹{cart.taxes}</span>
          </div>
          <div className="flex justify-between text-sm font-extrabold text-charcoal pt-2 border-t border-stone-200">
            <span>Grand Total</span>
            <span>₹{cart.total.toLocaleString("en-IN")}</span>
          </div>
        </div>

        {/* Locked delivery address */}
        <div className="flex items-start gap-1.5 pt-2 text-[11px] text-stone-500">
          <MapPin className="w-3.5 h-3.5 text-saffron-500 shrink-0 mt-0.5" />
          <span className="leading-snug">
            Delivering to <strong className="text-charcoal">{cart.delivery_address}</strong>{" "}
            <span className="text-stone-400">(locked profile address)</span>
          </span>
        </div>
      </div>

      {/* Actions */}
      {!alreadyOrdered && !isExpired && (
        <div className="px-4 py-3 bg-cream/70 border-t border-orange-100 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onConfirm(isHighValue, cart.total)}
            className={`flex-1 min-w-[190px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-extrabold text-white transition-all shadow-sm active:scale-[0.99] disabled:opacity-50 ${
              isHighValue
                ? "bg-amber-600 hover:bg-amber-700"
                : "bg-fresh-600 hover:bg-fresh-700 shadow-glow-green"
            }`}
          >
            <Check className="w-4 h-4" />
            {isHighValue
              ? `Confirm ₹${cart.total.toLocaleString("en-IN")} (> ₹2,000)`
              : "Confirm & Place Order (Yes)"}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onDecline}
            className="inline-flex items-center justify-center gap-1 px-3.5 py-2.5 rounded-xl text-sm font-bold text-stone-600 bg-white border border-stone-200 hover:bg-stone-100 transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
            Modify
          </button>
        </div>
      )}
    </div>
  );
}
