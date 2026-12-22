"use client";

import { useEffect, useState } from "react";
import {
  Bike,
  CheckCircle2,
  ChefHat,
  Clock,
  Loader2,
  PackageCheck,
  Receipt,
  ShoppingBag,
  Store,
  XCircle,
} from "lucide-react";
import {
  ORDER_STEPS,
  type CartSnapshot,
  type OrderStatus,
  type PreviewOrderResponse,
  type TrackedOrder,
  type UserProfile,
} from "@/lib/types";
import { CartContent } from "./CartContent";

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
  preview,
  previewBusy,
  placingOrder,
  orders,
  trackedOrder,
  sseConnected,
  cancellingOrder,
  onUpdateCartQty,
  onClearCart,
  onRequestDirectPreview,
  onConfirmDirectOrder,
  onCancelPreview,
  onRequestPreviewInChat,
  onSelectOrder,
  onCancelOrder,
}: {
  activeTab: "cart" | "track";
  onTabChange: (tab: "cart" | "track") => void;
  user: UserProfile | null;
  cart: CartSnapshot | null;
  cartBusyDishId: string | null;
  preview: PreviewOrderResponse | null;
  previewBusy: boolean;
  placingOrder: boolean;
  orders: TrackedOrder[];
  trackedOrder: TrackedOrder | null;
  sseConnected: boolean;
  cancellingOrder: boolean;
  onUpdateCartQty: (dishId: string, quantity: number) => void;
  onClearCart: () => void;
  onRequestDirectPreview: () => void;
  onConfirmDirectOrder: (confirmationId: string, confirmHighValue: boolean) => void;
  onCancelPreview: () => void;
  onRequestPreviewInChat: () => void;
  onSelectOrder: (orderId: string) => void;
  onCancelOrder: (orderId: string) => void;
}) {
  const [tick, setTick] = useState(0);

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

  return (
    <aside className="flex flex-col h-full bg-white border-l border-orange-100 overflow-hidden">
      {/* Segmented header */}
      <div className="p-3 border-b border-orange-100 bg-cream/60 shrink-0">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-orange-100/70">
          <button
            type="button"
            onClick={() => onTabChange("cart")}
            className={`py-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
              activeTab === "cart"
                ? "bg-white text-charcoal shadow-sm"
                : "text-stone-500 hover:text-charcoal"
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
            className={`py-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
              activeTab === "track"
                ? "bg-white text-charcoal shadow-sm"
                : "text-stone-500 hover:text-charcoal"
            }`}
          >
            <Bike className="w-3.5 h-3.5" />
            Track
            {hasLiveOrder && (
              <span className="w-2 h-2 rounded-full bg-fresh-600 animate-pulse" />
            )}
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === "cart" ? (
          <CartContent
            user={user}
            cart={cart}
            cartBusyDishId={cartBusyDishId}
            preview={preview}
            previewBusy={previewBusy}
            placingOrder={placingOrder}
            onUpdateCartQty={onUpdateCartQty}
            onClearCart={onClearCart}
            onRequestDirectPreview={onRequestDirectPreview}
            onConfirmDirectOrder={onConfirmDirectOrder}
            onCancelPreview={onCancelPreview}
            onRequestPreviewInChat={onRequestPreviewInChat}
          />
        ) : (
          <div className="space-y-4">
            {!trackedOrder ? (
              <div className="flex flex-col items-center justify-center text-center py-12 px-4">
                <div className="w-14 h-14 rounded-2xl bg-saffron-50 border border-orange-100 text-saffron-400 flex items-center justify-center mb-3">
                  <Bike className="w-6 h-6" />
                </div>
                <div className="text-sm font-extrabold text-charcoal">No active orders yet</div>
                <p className="text-xs text-stone-500 mt-1 max-w-[220px]">
                  Once you confirm an order, real-time SSE status updates appear here!
                </p>
              </div>
            ) : (
              <>
                {/* Live Order Header */}
                <div className="rounded-2xl bg-gradient-to-br from-charcoal to-stone-800 text-white p-4 space-y-3 shadow-card">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-saffron-300">
                          {trackedOrder.status === "CANCELLED"
                            ? "Order Cancelled"
                            : trackedOrder.status === "DELIVERED"
                              ? "Delivered"
                              : "Live Tracking"}
                        </span>
                        {sseConnected &&
                          trackedOrder.status !== "DELIVERED" &&
                          trackedOrder.status !== "CANCELLED" && (
                            <span className="inline-flex items-center gap-1 text-[9.5px] font-extrabold text-emerald-300">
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

                  {/* Animated 5-step progress */}
                  {trackedOrder.status !== "CANCELLED" ? (
                    <div className="flex items-center justify-between gap-1 pt-1">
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
                                    ? "bg-fresh-600 text-white"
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
                      className="w-full py-2 rounded-xl bg-white/10 hover:bg-rose-600 border border-white/15 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-50"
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
                <div className="rounded-2xl border border-orange-100 bg-white p-3.5 space-y-3 shadow-soft">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Status Timeline
                  </div>
                  <div className="space-y-3 relative pl-5">
                    <div className="absolute left-[7px] top-2 bottom-2 w-0.5 bg-orange-100" />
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
                                  : "bg-fresh-600"
                            }`}
                          />
                          <div className="text-xs font-extrabold text-charcoal flex items-center justify-between gap-2">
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

                {/* Items summary */}
                <div className="rounded-2xl border border-orange-100 bg-cream/70 p-3 space-y-1.5 text-xs">
                  {trackedOrder.items.map((i) => (
                    <div key={i.dish_id} className="flex justify-between gap-2 text-stone-700">
                      <span className="truncate">
                        <strong>{i.quantity}×</strong> {i.name}
                      </span>
                      <span className="font-bold shrink-0">₹{i.line_total}</span>
                    </div>
                  ))}
                  <div className="flex justify-between pt-1.5 border-t border-orange-200 font-extrabold text-charcoal">
                    <span>Total Paid</span>
                    <span>₹{trackedOrder.total}</span>
                  </div>
                </div>
              </>
            )}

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
                            : "bg-white border-orange-100 hover:bg-cream"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-charcoal truncate">
                            {o.restaurant.name}
                          </span>
                          <span
                            className={`text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-full ${
                              o.status === "DELIVERED"
                                ? "bg-fresh-100 text-fresh-800"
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
                          <span className="font-bold text-charcoal">₹{o.total}</span>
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

      {/* Footer */}
      <div className="px-4 py-2 border-t border-orange-100 bg-cream/60 text-[10px] text-stone-500 flex items-center justify-between shrink-0">
        <span className="inline-flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3 text-fresh-600" />
          Keyed by <code className="font-mono text-charcoal">dish_id</code>
        </span>
        <span className="font-mono">5% GST</span>
      </div>
    </aside>
  );
}
