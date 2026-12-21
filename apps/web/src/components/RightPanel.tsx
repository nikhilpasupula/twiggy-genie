"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  ChefHat,
  Clock,
  Loader2,
  MapPin,
  Minus,
  PackageCheck,
  Plus,
  Receipt,
  ShieldAlert,
  ShoppingBag,
  Store,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  ORDER_STEPS,
  type CartSnapshot,
  type OrderStatus,
  type TrackedOrder,
  type UserProfile,
} from "@/lib/types";
import { SpiceIndicator, VegIndicator } from "./VegBadge";

const STEP_META: Record<OrderStatus, { label: string; icon: typeof Clock }> = {
  PLACED: { label: "Placed", icon: Receipt },
  ACCEPTED: { label: "Accepted", icon: Store },
  PREPARING: { label: "Preparing", icon: ChefHat },
  OUT_FOR_DELIVERY: { label: "On the way", icon: Bike },
  DELIVERED: { label: "Delivered", icon: PackageCheck },
  CANCELLED: { label: "Cancelled", icon: XCircle },
};

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

export function RightPanel({
  activeTab,
  onTabChange,
  user,
  cart,
  cartBusyDishId,
  orders,
  trackedOrder,
  sseConnected,
  cancellingOrder,
  onUpdateCartQty,
  onClearCart,
  onRequestPreviewInChat,
  onSelectOrder,
  onCancelOrder,
}: {
  activeTab: "cart" | "track";
  onTabChange: (tab: "cart" | "track") => void;
  user: UserProfile | null;
  cart: CartSnapshot | null;
  cartBusyDishId: string | null;
  orders: TrackedOrder[];
  trackedOrder: TrackedOrder | null;
  sseConnected: boolean;
  cancellingOrder: boolean;
  onUpdateCartQty: (dishId: string, quantity: number) => void;
  onClearCart: () => void;
  onRequestPreviewInChat: () => void;
  onSelectOrder: (orderId: string) => void;
  onCancelOrder: (orderId: string) => void;
}) {
  const [tick, setTick] = useState(0);

  // Live ETA countdown ticker
  useEffect(() => {
    if (
      !trackedOrder ||
      trackedOrder.status === "DELIVERED" ||
      trackedOrder.status === "CANCELLED"
    ) {
      return;
    }
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [trackedOrder]);

  const itemCount = cart?.items.reduce((sum, i) => sum + i.quantity, 0) ?? 0;
  const hasLiveOrder = orders.some(
    (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED",
  );

  // Calculate live ETA countdown in mm:ss
  let etaDisplay = "";
  if (trackedOrder && trackedOrder.status !== "DELIVERED" && trackedOrder.status !== "CANCELLED") {
    void tick;
    const totalMs = trackedOrder.eta_minutes * 60 * 1000;
    const elapsedMs = Math.max(0, Date.now() - Date.parse(trackedOrder.placed_at));
    const remainingSec = Math.max(0, Math.round((totalMs - elapsedMs) / 1000));
    const mins = Math.floor(remainingSec / 60);
    const secs = remainingSec % 60;
    etaDisplay = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  // Budget bar calculation
  const budget = user?.budget ?? null;
  const budgetPct = budget && cart ? Math.min(100, Math.round((cart.total / budget) * 100)) : 0;
  const currentStepIdx = trackedOrder ? ORDER_STEPS.indexOf(trackedOrder.status) : -1;

  return (
    <aside className="flex flex-col h-full bg-white border-l border-stone-200/80 overflow-hidden">
      {/* Segmented header */}
      <div className="p-3 border-b border-stone-200/70 bg-white/80 backdrop-blur-md shrink-0">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-100">
          <button
            type="button"
            onClick={() => onTabChange("cart")}
            className={`py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
              activeTab === "cart"
                ? "bg-white text-stone-900 shadow-sm"
                : "text-stone-500 hover:text-stone-800"
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Live Cart
            {itemCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-saffron-500 text-white text-[10px] leading-none font-extrabold">
                {itemCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange("track")}
            className={`py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
              activeTab === "track"
                ? "bg-white text-stone-900 shadow-sm"
                : "text-stone-500 hover:text-stone-800"
            }`}
          >
            <Bike className="w-3.5 h-3.5" />
            Track
            {hasLiveOrder && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            )}
          </button>
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === "cart" ? (
          !cart || cart.empty || !cart.restaurant ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
              <div className="w-14 h-14 rounded-2xl bg-stone-100 text-stone-400 flex items-center justify-center mb-3">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <div className="text-sm font-bold text-stone-800">Your cart is empty</div>
              <p className="text-xs text-stone-500 mt-1 max-w-[220px]">
                Ask Genie for spicy veg bowls, Jain lunch, or biryani — items appear here live!
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Restaurant header */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-stone-900 truncate">
                    {cart.restaurant.name}
                  </div>
                  <div className="text-[11px] text-stone-500 flex items-center gap-1.5 mt-0.5 flex-wrap">
                    <span>{cart.restaurant.city}</span>
                    <span>•</span>
                    <span>{cart.restaurant.distance_km} km</span>
                    <span>•</span>
                    <span className="font-semibold text-stone-700">{cart.eta_minutes} min ETA</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClearCart}
                  className="text-[11px] font-bold text-stone-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition-colors"
                  title="Clear cart"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Cart warnings */}
              {cart.requires_high_value_confirmation && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2.5 flex items-start gap-2 text-xs text-amber-950">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Above ₹2,000 Threshold</div>
                    <div className="text-[11px] text-amber-900/90">
                      Requires an explicit second confirmation before placing.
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
                      className="rounded-2xl border border-stone-200/80 bg-white p-3 space-y-2 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <VegIndicator
                              vegType={item.veg_type}
                              jainFriendly={item.jain_friendly}
                              size="xs"
                            />
                            <span className="text-xs font-bold text-stone-900 truncate">
                              {item.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-stone-400 flex-wrap">
                            <span className="font-mono bg-stone-100 px-1.5 py-0.5 rounded text-stone-600">
                              {item.dish_id}
                            </span>
                            <SpiceIndicator level={item.spice_level} />
                            <span>{item.prep_minutes}m prep</span>
                          </div>
                        </div>
                        <div className="text-xs font-extrabold text-stone-900 shrink-0">
                          ₹{item.line_total}
                        </div>
                      </div>

                      {!item.safe_for_user && (
                        <div className="text-[10.5px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{item.blocked_reasons.join(", ")}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-stone-500">₹{item.unit_price} each</span>

                        <div className="inline-flex items-center rounded-lg border border-saffron-200 bg-saffron-50/70 overflow-hidden">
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
                  );
                })}
              </div>

              {/* Budget progress bar */}
              {budget !== null && (
                <div className="rounded-2xl border border-stone-200/80 bg-stone-50/60 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-stone-600">Saved Budget</span>
                    <span
                      className={`font-extrabold ${
                        cart.exceeds_user_budget ? "text-rose-600" : "text-emerald-700"
                      }`}
                    >
                      ₹{cart.total} / ₹{budget}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-stone-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        cart.exceeds_user_budget
                          ? "bg-rose-500"
                          : budgetPct >= 80
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                      style={{ width: `${budgetPct}%` }}
                    />
                  </div>
                  {cart.exceeds_user_budget && (
                    <div className="text-[10px] font-semibold text-rose-600">
                      ₹{cart.total - budget} above your soft budget preference
                    </div>
                  )}
                </div>
              )}

              {/* Bill breakdown */}
              <div className="rounded-2xl border border-stone-200 bg-white p-3.5 space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                  Bill Details
                </div>
                <div className="space-y-1.5 text-xs text-stone-600">
                  <div className="flex justify-between">
                    <span>Item Subtotal</span>
                    <span className="font-semibold text-stone-800">₹{cart.subtotal}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Delivery Fee ({cart.restaurant.distance_km} km)</span>
                    <span className="font-semibold text-stone-800">₹{cart.delivery_fee}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Taxes &amp; Charges (5% GST)</span>
                    <span className="font-semibold text-stone-800">₹{cart.taxes}</span>
                  </div>
                  <div className="flex justify-between text-sm font-extrabold text-stone-900 pt-2 border-t border-stone-200">
                    <span>To Pay</span>
                    <span>₹{cart.total.toLocaleString("en-IN")}</span>
                  </div>
                </div>
                <div className="flex items-start gap-1.5 pt-2 border-t border-dashed border-stone-200 text-[10.5px] text-stone-500">
                  <MapPin className="w-3.5 h-3.5 text-saffron-500 shrink-0 mt-0.5" />
                  <span className="leading-snug">{cart.delivery_address}</span>
                </div>
              </div>

              {/* Action button */}
              <button
                type="button"
                onClick={onRequestPreviewInChat}
                className="w-full py-3 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white font-bold text-sm shadow-glow transition-all active:scale-[0.99]"
              >
                Preview &amp; Confirm in Chat →
              </button>
            </div>
          )
        ) : (
          /* Real-Time Order Tracker (G3 SSE) */
          <div className="space-y-4">
            {!trackedOrder ? (
              <div className="flex flex-col items-center justify-center text-center py-12 px-4">
                <div className="w-14 h-14 rounded-2xl bg-stone-100 text-stone-400 flex items-center justify-center mb-3">
                  <Bike className="w-6 h-6" />
                </div>
                <div className="text-sm font-bold text-stone-800">No active orders yet</div>
                <p className="text-xs text-stone-500 mt-1 max-w-[220px]">
                  Once you confirm an order with Genie, live SSE status updates appear here!
                </p>
              </div>
            ) : (
              <>
                {/* Live order header card */}
                <div className="rounded-2xl border border-stone-200 bg-gradient-to-br from-stone-900 to-stone-800 text-white p-4 space-y-3 shadow-card">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-saffron-300">
                          {trackedOrder.status === "CANCELLED"
                            ? "Order Cancelled"
                            : trackedOrder.status === "DELIVERED"
                              ? "Delivered"
                              : "Live Tracking"}
                        </span>
                        {sseConnected &&
                          trackedOrder.status !== "DELIVERED" &&
                          trackedOrder.status !== "CANCELLED" && (
                            <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-300">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              SSE
                            </span>
                          )}
                      </div>
                      <div className="text-base font-extrabold truncate mt-0.5">
                        {trackedOrder.restaurant.name}
                      </div>
                      <div className="text-[11px] font-mono text-stone-400">
                        {trackedOrder.order_id}
                      </div>
                    </div>

                    {etaDisplay && (
                      <div className="px-2.5 py-1.5 rounded-xl bg-white/10 backdrop-blur-sm text-center shrink-0">
                        <div className="text-[9.5px] uppercase tracking-wider text-stone-300 font-bold">
                          ETA
                        </div>
                        <div className="text-sm font-mono font-extrabold text-saffron-300">
                          {etaDisplay}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Animated 5-step progress bar */}
                  {trackedOrder.status !== "CANCELLED" ? (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between gap-1">
                        {ORDER_STEPS.map((step, idx) => {
                          const done = idx <= currentStepIdx;
                          const isCurrent = idx === currentStepIdx;
                          const Icon = STEP_META[step].icon;
                          return (
                            <div key={step} className="flex-1 flex flex-col items-center gap-1">
                              <div
                                className={`w-7 h-7 rounded-full flex items-center justify-center transition-all duration-300 ${
                                  isCurrent
                                    ? "bg-saffron-500 text-white ring-4 ring-saffron-500/30 scale-105"
                                    : done
                                      ? "bg-emerald-500 text-white"
                                      : "bg-white/10 text-stone-400"
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                              </div>
                              <span
                                className={`text-[9px] font-bold text-center leading-tight ${
                                  done ? "text-white" : "text-stone-400"
                                }`}
                              >
                                {STEP_META[step].label.split(" ")[0]}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-rose-500/20 border border-rose-400/30 px-3 py-2 text-xs text-rose-100">
                      {trackedOrder.cancel_reason || "Cancelled by user"}
                    </div>
                  )}

                  {trackedOrder.can_cancel && (
                    <button
                      type="button"
                      disabled={cancellingOrder}
                      onClick={() => onCancelOrder(trackedOrder.order_id)}
                      className="w-full py-2 rounded-xl bg-white/10 hover:bg-rose-600/90 border border-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-50"
                    >
                      {cancellingOrder ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      Cancel Order
                    </button>
                  )}
                </div>

                {/* Vertical timeline */}
                <div className="rounded-2xl border border-stone-200 bg-white p-3.5 space-y-3">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Status Timeline
                  </div>
                  <div className="space-y-3 relative pl-5">
                    <div className="absolute left-[7px] top-2 bottom-2 w-0.5 bg-stone-200" />
                    {trackedOrder.timeline.map((evt, idx) => {
                      const isLatest = idx === trackedOrder.timeline.length - 1;
                      return (
                        <div key={`${evt.status}-${idx}`} className="relative">
                          <span
                            className={`absolute -left-5 top-1 w-3.5 h-3.5 rounded-full border-2 border-white shadow-sm ${
                              evt.status === "CANCELLED"
                                ? "bg-rose-500"
                                : isLatest
                                  ? "bg-saffron-500 animate-pulse"
                                  : "bg-emerald-500"
                            }`}
                          />
                          <div className="text-xs font-bold text-stone-900 flex items-center justify-between gap-2">
                            <span>{STEP_META[evt.status]?.label ?? evt.status}</span>
                            <span className="font-mono text-[10px] font-normal text-stone-400">
                              {formatTime(evt.emitted_at)}
                            </span>
                          </div>
                          <div className="text-[11px] text-stone-500 leading-snug">
                            {evt.message}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Order items summary */}
                <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3 space-y-1.5 text-xs">
                  {trackedOrder.items.map((i) => (
                    <div key={i.dish_id} className="flex justify-between gap-2 text-stone-700">
                      <span className="truncate">
                        <strong>{i.quantity}×</strong> {i.name}
                      </span>
                      <span className="font-semibold shrink-0">₹{i.line_total}</span>
                    </div>
                  ))}
                  <div className="flex justify-between pt-1.5 border-t border-stone-200 font-extrabold text-stone-900">
                    <span>Total Paid</span>
                    <span>₹{trackedOrder.total}</span>
                  </div>
                </div>
              </>
            )}

            {/* Past orders selector */}
            {orders.length > 1 && (
              <div className="space-y-2 pt-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400 px-1">
                  Recent Orders
                </div>
                <div className="space-y-1.5">
                  {orders.map((o) => {
                    const selected = o.order_id === trackedOrder?.order_id;
                    return (
                      <button
                        key={o.order_id}
                        type="button"
                        onClick={() => onSelectOrder(o.order_id)}
                        className={`w-full p-2.5 rounded-xl border text-left transition-all ${
                          selected
                            ? "bg-saffron-50 border-saffron-200"
                            : "bg-white border-stone-200 hover:bg-stone-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-stone-800 truncate">
                            {o.restaurant.name}
                          </span>
                          <span
                            className={`text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-full ${
                              o.status === "DELIVERED"
                                ? "bg-emerald-100 text-emerald-700"
                                : o.status === "CANCELLED"
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-saffron-100 text-saffron-700"
                            }`}
                          >
                            {o.status}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-stone-500 flex items-center justify-between mt-0.5">
                          <span className="font-mono">{o.order_id}</span>
                          <span className="font-bold text-stone-700">₹{o.total}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Subtle footer badge */}
      <div className="px-4 py-2 border-t border-stone-100 bg-stone-50/70 text-[10px] text-stone-400 flex items-center justify-between shrink-0">
        <span className="inline-flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3 text-emerald-500" />
          Keyed strictly by <code className="font-mono text-stone-500">dish_id</code>
        </span>
        <span className="font-mono">5% GST</span>
      </div>
    </aside>
  );
}
