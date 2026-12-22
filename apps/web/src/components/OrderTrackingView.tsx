"use client";

import { useEffect, useState } from "react";
import {
  Bike,
  ChefHat,
  Clock,
  Loader2,
  MapPin,
  PackageCheck,
  Radio,
  Receipt,
  RotateCcw,
  Store,
  XCircle,
} from "lucide-react";
import { ORDER_STEPS, type OrderStatus, type TrackedOrder } from "@/lib/types";
import { formatOrderDate, formatOrderTime } from "@/lib/format";
import { FoodVisual } from "./FoodVisual";

const STEP_DETAILS: Record<
  OrderStatus,
  { label: string; subtitle: string; icon: typeof Clock }
> = {
  PLACED: {
    label: "Order Placed",
    subtitle: "Sent to kitchen for confirmation",
    icon: Receipt,
  },
  ACCEPTED: {
    label: "Accepted",
    subtitle: "Kitchen confirmed your order",
    icon: Store,
  },
  PREPARING: {
    label: "Preparing",
    subtitle: "Chefs are cooking your meal fresh",
    icon: ChefHat,
  },
  OUT_FOR_DELIVERY: {
    label: "Out for Delivery",
    subtitle: "Delivery partner is on the way",
    icon: Bike,
  },
  DELIVERED: {
    label: "Delivered",
    subtitle: "Enjoy your delicious meal!",
    icon: PackageCheck,
  },
  CANCELLED: {
    label: "Cancelled",
    subtitle: "This order was cancelled",
    icon: XCircle,
  },
};

export function OrderTrackingView({
  orders,
  trackedOrder,
  sseConnected,
  cancellingOrder,
  onSelectOrder,
  onCancelOrder,
  onReorderOrder,
  onBrowseFood,
}: {
  orders: TrackedOrder[];
  trackedOrder: TrackedOrder | null;
  sseConnected: boolean;
  cancellingOrder: boolean;
  onSelectOrder: (orderId: string) => void;
  onCancelOrder: (orderId: string) => void;
  onReorderOrder: (order: TrackedOrder) => void;
  onBrowseFood: () => void;
}) {
  const [tick, setTick] = useState(0);
  const [historyFilter, setHistoryFilter] = useState<"all" | "active" | "delivered" | "cancelled">(
    "all",
  );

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

  const currentStepIdx = trackedOrder ? ORDER_STEPS.indexOf(trackedOrder.status) : -1;
  const filteredOrders = orders.filter((o) => {
    if (historyFilter === "active") return o.status !== "DELIVERED" && o.status !== "CANCELLED";
    if (historyFilter === "delivered") return o.status === "DELIVERED";
    if (historyFilter === "cancelled") return o.status === "CANCELLED";
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-fade-in-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-charcoal tracking-tight">
            Live Order Tracking
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
            Real-time 5-step delivery updates streamed via Server-Sent Events (
            <code className="font-mono text-saffron-700">/api/orders/:id/stream</code>)
          </p>
        </div>

        {sseConnected && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-fresh-50 border border-fresh-100 text-fresh-700 text-xs font-extrabold">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            SSE Stream Connected
          </span>
        )}
      </div>

      {!trackedOrder ? (
        <div className="rounded-3xl bg-white border border-orange-100 p-12 text-center space-y-3 shadow-soft">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-saffron-50 text-saffron-500 flex items-center justify-center">
            <Bike className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-extrabold text-charcoal">No orders placed yet</h2>
          <p className="text-xs sm:text-sm text-stone-500 max-w-md mx-auto">
            Browse dishes or order with Genie AI Concierge — once placed, your live 5-step tracker
            and ETA countdown will stream right here.
          </p>
          <button
            type="button"
            onClick={onBrowseFood}
            className="px-5 py-2.5 rounded-2xl bg-saffron-500 hover:bg-saffron-600 text-white text-sm font-extrabold shadow-glow transition-all"
          >
            Order Your First Meal
          </button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-[1.55fr_1fr] gap-6">
          {/* Main Active Tracker Card */}
          <div className="space-y-5">
            <div className="rounded-3xl bg-gradient-to-br from-charcoal via-stone-900 to-stone-800 text-white p-6 sm:p-7 shadow-card space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold uppercase tracking-wider ${
                        trackedOrder.status === "DELIVERED"
                          ? "bg-fresh-600 text-white"
                          : trackedOrder.status === "CANCELLED"
                            ? "bg-rose-600 text-white"
                            : "bg-saffron-500 text-white"
                      }`}
                    >
                      {STEP_DETAILS[trackedOrder.status]?.label ?? trackedOrder.status}
                    </span>
                    <span className="font-mono text-xs text-stone-400">
                      {trackedOrder.order_id}
                    </span>
                  </div>
                  <h2 className="text-2xl font-extrabold">{trackedOrder.restaurant.name}</h2>
                  <p className="text-xs text-stone-300">{trackedOrder.restaurant.city}</p>
                </div>

                {etaDisplay && (
                  <div className="px-4 py-2.5 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/10 text-center">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-saffron-300">
                      Live ETA
                    </div>
                    <div className="text-2xl font-mono font-extrabold text-white mt-0.5">
                      {etaDisplay}
                    </div>
                  </div>
                )}
              </div>

              {/* 5-step horizontal animated stepper */}
              {trackedOrder.status !== "CANCELLED" ? (
                <div className="relative pt-2">
                  <div className="hidden sm:block absolute top-7 left-6 right-6 h-1 bg-white/15 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-fresh-500 to-saffron-500 transition-all duration-500"
                      style={{
                        width: `${Math.max(0, (currentStepIdx / (ORDER_STEPS.length - 1)) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-5 gap-2 relative">
                    {ORDER_STEPS.map((step, idx) => {
                      const done = idx <= currentStepIdx;
                      const isCurrent = idx === currentStepIdx;
                      const Icon = STEP_DETAILS[step].icon;
                      return (
                        <div key={step} className="flex flex-col items-center text-center gap-2">
                          <div
                            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center transition-all duration-300 ${
                              isCurrent
                                ? "bg-saffron-500 text-white ring-4 ring-saffron-500/30 scale-110 shadow-glow"
                                : done
                                  ? "bg-fresh-600 text-white"
                                  : "bg-white/10 text-stone-400"
                            }`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          <div>
                            <div
                              className={`text-[10.5px] font-extrabold leading-tight ${
                                done ? "text-white" : "text-stone-400"
                              }`}
                            >
                              {STEP_DETAILS[step].label.replace("Out for ", "")}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-rose-500/20 border border-rose-400/30 p-4 text-sm text-rose-100 font-semibold">
                  {trackedOrder.cancel_reason || "Order was cancelled before preparation started."}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {trackedOrder.can_cancel && (
                  <button
                    type="button"
                    disabled={cancellingOrder}
                    onClick={() => onCancelOrder(trackedOrder.order_id)}
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    {cancellingOrder ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <XCircle className="w-4 h-4" />
                    )}
                    Cancel Order
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onReorderOrder(trackedOrder)}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reorder Items
                </button>
              </div>
            </div>

            {/* Event Log Timeline */}
            <div className="rounded-3xl bg-white border border-orange-100 p-5 sm:p-6 shadow-soft space-y-4">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-stone-400">
                Live Event Timeline
              </h3>
              <div className="space-y-4 relative pl-6">
                <div className="absolute left-[9px] top-2 bottom-2 w-0.5 bg-orange-100" />
                {trackedOrder.timeline.map((evt, idx) => {
                  const isLatest = idx === trackedOrder.timeline.length - 1;
                  return (
                    <div key={`${evt.status}-${idx}`} className="relative">
                      <span
                        className={`absolute -left-6 top-1 w-4 h-4 rounded-full border-2 border-white shadow-sm ${
                          evt.status === "CANCELLED"
                            ? "bg-rose-500"
                            : isLatest
                              ? "bg-saffron-500 animate-pulse"
                              : "bg-fresh-600"
                        }`}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-charcoal">
                          {STEP_DETAILS[evt.status]?.label ?? evt.status}
                        </span>
                        <span className="font-mono text-xs text-stone-400">
                          {formatOrderTime(evt.emitted_at)}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 mt-0.5">{evt.message}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right column: Delivery summary + order list */}
          <div className="space-y-5">
            <div className="rounded-3xl bg-white border border-orange-100 p-5 shadow-soft space-y-4">
              <h3 className="text-sm font-extrabold text-charcoal">Delivery Summary</h3>
              <div className="space-y-2.5">
                {trackedOrder.items.map((item) => (
                  <div key={item.dish_id} className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-orange-100">
                      <FoodVisual name={item.name} className="w-full h-full" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-extrabold text-charcoal truncate">
                        {item.quantity}× {item.name}
                      </div>
                      <div className="text-[10px] font-mono text-stone-400">{item.dish_id}</div>
                    </div>
                    <span className="text-xs font-extrabold text-charcoal">₹{item.line_total}</span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-dashed border-stone-200 space-y-1.5 text-xs text-stone-600">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-bold text-charcoal">₹{trackedOrder.subtotal}</span>
                </div>
                <div className="flex justify-between">
                  <span>Delivery Fee</span>
                  <span className="font-bold text-charcoal">₹{trackedOrder.delivery_fee}</span>
                </div>
                <div className="flex justify-between">
                  <span>Taxes (5% GST)</span>
                  <span className="font-bold text-charcoal">₹{trackedOrder.taxes}</span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-charcoal pt-2 border-t border-stone-200">
                  <span>Grand Total</span>
                  <span>₹{trackedOrder.total}</span>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-2xl bg-cream border border-orange-100 p-3 text-xs text-stone-600">
                <MapPin className="w-4 h-4 text-saffron-500 shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold text-charcoal">Delivery Address</div>
                  <div>{trackedOrder.delivery_address}</div>
                </div>
              </div>
            </div>

            {orders.length > 0 && (
              <div className="rounded-3xl bg-white border border-orange-100 p-5 shadow-soft space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-charcoal">
                    Order History ({orders.length})
                  </h3>
                </div>

                {/* History filter pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {(["all", "active", "delivered", "cancelled"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setHistoryFilter(tab)}
                      className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold capitalize border transition-colors shrink-0 ${
                        historyFilter === tab
                          ? "bg-saffron-500 text-white border-saffron-500"
                          : "bg-cream text-stone-600 border-orange-100 hover:border-saffron-300"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {filteredOrders.length === 0 ? (
                    <div className="text-center text-xs text-stone-400 py-5">
                      No {historyFilter} orders.
                    </div>
                  ) : (
                    filteredOrders.map((o) => {
                      const active = o.order_id === trackedOrder.order_id;
                      return (
                        <button
                          key={o.order_id}
                          type="button"
                          onClick={() => onSelectOrder(o.order_id)}
                          className={`w-full p-3 rounded-2xl border text-left transition-all ${
                            active
                              ? "bg-saffron-50 border-saffron-300 shadow-sm"
                              : "bg-cream/50 border-orange-100 hover:bg-cream"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-charcoal truncate">
                              {o.restaurant.name}
                            </span>
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                                o.status === "DELIVERED"
                                  ? "bg-fresh-100 text-fresh-800"
                                  : o.status === "CANCELLED"
                                    ? "bg-rose-100 text-rose-700"
                                    : "bg-saffron-100 text-saffron-800"
                              }`}
                            >
                              {o.status}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-stone-500 mt-1 gap-2">
                            <span className="font-mono truncate">
                              {o.order_id} · {formatOrderDate(o.placed_at)}
                            </span>
                            <span className="font-extrabold text-charcoal shrink-0">₹{o.total}</span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
