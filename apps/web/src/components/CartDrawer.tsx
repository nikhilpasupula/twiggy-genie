"use client";

import { ShoppingBag, X } from "lucide-react";
import type { CartSnapshot, PreviewOrderResponse, UserProfile } from "@/lib/types";
import { CartContent } from "./CartContent";

export function CartDrawer({
  open,
  onClose,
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
  open: boolean;
  onClose: () => void;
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
  onExploreDishes: () => void;
}) {
  if (!open) return null;

  const itemCount = cart?.items.reduce((sum, i) => sum + i.quantity, 0) ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-charcoal/45 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col animate-slide-in-right">
        <div className="px-5 py-4 border-b border-orange-100 bg-cream/70 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-saffron-500 text-white flex items-center justify-center shadow-sm">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-charcoal">
                Live Cart {itemCount > 0 ? `(${itemCount})` : ""}
              </h2>
              <p className="text-[11px] text-stone-500">
                Strictly keyed by <code className="font-mono text-saffron-700">dish_id</code>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-orange-100 flex items-center justify-center text-stone-600"
            aria-label="Close cart"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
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
            onRequestPreviewInChat={() => {
              onClose();
              onRequestPreviewInChat();
            }}
            onExploreDishes={() => {
              onClose();
              onExploreDishes();
            }}
          />
        </div>
      </div>
    </div>
  );
}
