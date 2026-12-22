"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { ApiError, addCartItemApi, fetchRestaurantMenu } from "@/lib/api";
import { deriveDishCulinaryProfile, stripUntrustedWrapper } from "@/lib/format";
import type {
  CartSnapshot,
  CatalogMenuDish,
  RestaurantMenuResponse,
  UserProfile,
} from "@/lib/types";
import { FoodVisual } from "./FoodVisual";
import { SpiceIndicator, SpiceMeter, VegIndicator } from "./VegBadge";

interface BlockedFeedback {
  dishId: string;
  dishName: string;
  code: string;
  message: string;
}

interface ConflictPrompt {
  dishId: string;
  dishName: string;
  quantity: number;
  message: string;
}

type MenuFilterPill = "all" | "safe" | "jain" | "veg" | "mild" | "spicy";

export function RestaurantMenuDrawer({
  restaurantId,
  focusDishId,
  token,
  user,
  cart,
  onClose,
  onOpenCart,
  onCartUpdated,
  onNotify,
}: {
  restaurantId: string | null;
  focusDishId?: string;
  token: string | null;
  user: UserProfile | null;
  cart?: CartSnapshot | null;
  onClose: () => void;
  onOpenCart?: () => void;
  onCartUpdated: (cart: CartSnapshot) => void;
  onNotify: (text: string, tone?: "ok" | "error") => void;
}) {
  const [menuData, setMenuData] = useState<RestaurantMenuResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [menuSearch, setMenuSearch] = useState("");
  const [filterPill, setFilterPill] = useState<MenuFilterPill>("all");
  const [selectedDish, setSelectedDish] = useState<CatalogMenuDish | null>(null);
  const [detailQty, setDetailQty] = useState(1);

  const [addingDishId, setAddingDishId] = useState<string | null>(null);
  const [blockedFeedback, setBlockedFeedback] = useState<BlockedFeedback | null>(null);
  const [conflictPrompt, setConflictPrompt] = useState<ConflictPrompt | null>(null);
  const [lastAddedDishId, setLastAddedDishId] = useState<string | null>(null);

  useEffect(() => {
    if (!restaurantId) {
      setMenuData(null);
      setSelectedDish(null);
      setBlockedFeedback(null);
      setConflictPrompt(null);
      setMenuSearch("");
      setFilterPill("all");
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setBlockedFeedback(null);
    setConflictPrompt(null);

    fetchRestaurantMenu(restaurantId, { safe_only: false }, token)
      .then((res) => {
        if (cancelled) return;
        setMenuData(res);
        if (focusDishId) {
          const found = res.dishes.find((d) => d.id === focusDishId) ?? null;
          setSelectedDish(found);
          setDetailQty(1);
        } else {
          setSelectedDish(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load menu.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [restaurantId, focusDishId, token, user?.diet, user?.allergens]);

  if (!restaurantId) return null;

  const handleAddToCart = async (
    dish: CatalogMenuDish,
    quantity = 1,
    replaceCart = false,
  ) => {
    if (!token) {
      onNotify("Please wait for your session to initialize.", "error");
      return;
    }
    setAddingDishId(dish.id);
    setBlockedFeedback(null);
    setConflictPrompt(null);

    try {
      // Strictly key cart actions by dish_id (never dish name)
      const updated = await addCartItemApi(token, {
        dish_id: dish.id,
        quantity,
        replace_cart: replaceCart,
        mode: "increment",
      });
      onCartUpdated(updated);
      setLastAddedDishId(dish.id);
      setTimeout(() => setLastAddedDishId((prev) => (prev === dish.id ? null : prev)), 2000);
      onNotify(`Added ${quantity}× ${dish.name} (${dish.id}) to cart`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "MULTI_RESTAURANT_CONFLICT") {
          setConflictPrompt({
            dishId: dish.id,
            dishName: dish.name,
            quantity,
            message: err.message,
          });
        } else {
          setBlockedFeedback({
            dishId: dish.id,
            dishName: dish.name,
            code: err.code,
            message: err.message,
          });
          onNotify(`Blocked: ${err.code}`, "error");
        }
      } else {
        onNotify(err instanceof Error ? err.message : "Could not add dish", "error");
      }
    } finally {
      setAddingDishId(null);
    }
  };

  const filteredDishes = (menuData?.dishes ?? []).filter((d) => {
    if (filterPill === "safe" && !d.safe_for_user) return false;
    if (filterPill === "jain" && !d.jain_friendly) return false;
    if (filterPill === "veg" && d.veg_type !== "veg") return false;
    if (filterPill === "mild" && d.spice_level > 1) return false;
    if (filterPill === "spicy" && d.spice_level < 3) return false;
    if (menuSearch.trim()) {
      const q = menuSearch.toLowerCase();
      return (
        d.name.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q) ||
        d.categories.some((c) => c.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const rest = menuData?.restaurant;
  const cleanDescription = stripUntrustedWrapper(rest?.description_safe);
  const cartItemCount = cart?.items.reduce((sum, i) => sum + i.quantity, 0) ?? 0;

  const selectedProfile =
    selectedDish && rest ? deriveDishCulinaryProfile(selectedDish, rest.cuisine) : null;

  const menuPills: Array<{ id: MenuFilterPill; label: string }> = [
    { id: "all", label: `All (${menuData?.dishes.length ?? 0})` },
    { id: "safe", label: "Safe Only" },
    { id: "veg", label: "Veg" },
    { id: "jain", label: "Jain" },
    { id: "mild", label: "Mild (0–1)" },
    { id: "spicy", label: "Spicy (3+)" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-charcoal/50 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <div className="relative w-full max-w-xl bg-cream h-full shadow-2xl flex flex-col animate-slide-in-right overflow-hidden">
        {/* Top Close Bar */}
        <div className="px-4 py-3 bg-white border-b border-orange-100 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {selectedDish ? (
              <button
                type="button"
                onClick={() => setSelectedDish(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-saffron-700 text-xs font-extrabold transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Menu
              </button>
            ) : (
              <span className="text-xs font-extrabold uppercase tracking-wider text-saffron-600 inline-flex items-center gap-1.5">
                <UtensilsCrossed className="w-3.5 h-3.5" />
                Restaurant Menu &amp; M5 Check
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-stone-100 flex items-center justify-center text-stone-600"
            aria-label="Close drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-2 text-stone-500">
              <Loader2 className="w-6 h-6 animate-spin text-saffron-500" />
              <span className="text-xs font-semibold">Loading menu &amp; checking M5 guardrails...</span>
            </div>
          ) : error || !rest ? (
            <div className="p-8 text-center space-y-2">
              <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
              <div className="text-sm font-extrabold text-charcoal">{error || "Menu unavailable"}</div>
            </div>
          ) : selectedDish ? (
            /* Rich Dish Detail View */
            <div className="pb-8 animate-fade-in-up">
              <div className="relative">
                <FoodVisual
                  cuisine={rest.cuisine}
                  name={selectedDish.name}
                  categories={selectedDish.categories}
                  className="h-60 w-full"
                  showTag
                />
                <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/25 to-transparent pointer-events-none" />
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-charcoal/80 text-white font-mono text-[11px] font-bold backdrop-blur-sm">
                  {selectedDish.id}
                </span>
                <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-fresh-600 text-white text-xs font-extrabold shadow-sm">
                  <Star className="w-3.5 h-3.5 fill-white" />
                  {selectedDish.rating.toFixed(1)}
                </span>
                <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 text-charcoal text-[11px] font-extrabold shadow-sm">
                  <Clock className="w-3.5 h-3.5 text-saffron-500" />
                  {selectedDish.eta_minutes} min ETA
                </span>
              </div>

              <div className="p-5 space-y-4">
                {/* Title & Diet */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <VegIndicator
                      vegType={selectedDish.veg_type}
                      jainFriendly={selectedDish.jain_friendly}
                      size="md"
                      showLabel
                    />
                    <span className="text-xs font-semibold text-stone-400">·</span>
                    <span className="text-xs font-bold text-stone-500">{rest.name}</span>
                    {!rest.is_open && (
                      <span className="px-2 py-0.5 rounded-full bg-charcoal text-white text-[10px] font-extrabold">
                        Kitchen Closed
                      </span>
                    )}
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-xl sm:text-2xl font-extrabold text-charcoal leading-tight">
                      {selectedDish.name}
                    </h2>
                    <div className="text-xl font-extrabold text-charcoal shrink-0">
                      ₹{selectedDish.price}
                    </div>
                  </div>
                </div>

                {/* Guardrail feedback / status banner */}
                {!selectedDish.safe_for_user ? (
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-rose-800 uppercase tracking-wide">
                      <ShieldAlert className="w-4 h-4 text-rose-600" />
                      M5 Guardrail Warning
                    </div>
                    <p className="text-xs text-rose-700 font-semibold leading-relaxed">
                      Blocked for your active profile ({user?.diet.toUpperCase()}):{" "}
                      {selectedDish.blocked_reasons.join(", ")}. You can click Add below to verify
                      the live backend M5 hard block.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-fresh-50 border border-fresh-100 px-4 py-3 flex items-center gap-2 text-xs font-bold text-fresh-800">
                    <ShieldCheck className="w-4 h-4 text-fresh-600 shrink-0" />
                    Safe for your active {user?.diet.toUpperCase()} &amp; allergen profile!
                  </div>
                )}

                {blockedFeedback?.dishId === selectedDish.id && (
                  <div className="rounded-2xl bg-rose-600 text-white p-4 space-y-1 shadow-md animate-fade-in-up">
                    <div className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" />
                      {blockedFeedback.code}
                    </div>
                    <div className="text-xs text-rose-50 leading-relaxed">
                      {blockedFeedback.message}
                    </div>
                  </div>
                )}

                {conflictPrompt?.dishId === selectedDish.id && (
                  <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-2.5">
                    <div className="text-xs font-bold text-amber-950">{conflictPrompt.message}</div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleAddToCart(selectedDish, conflictPrompt.quantity, true)}
                        className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold"
                      >
                        Replace Cart &amp; Add
                      </button>
                      <button
                        type="button"
                        onClick={() => setConflictPrompt(null)}
                        className="px-3 py-2 rounded-xl bg-white border border-amber-200 text-amber-900 text-xs font-bold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Description & Key Ingredient Highlights */}
                {selectedProfile && (
                  <div className="rounded-2xl bg-white border border-orange-100 p-4 space-y-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                      <Sparkles className="w-3.5 h-3.5 text-saffron-500" />
                      Dish Description &amp; Culinary Notes
                    </div>
                    <p className="text-xs sm:text-[13px] text-stone-700 leading-relaxed">
                      {selectedProfile.summary}
                    </p>
                    <div className="space-y-1.5">
                      <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-stone-400">
                        Typical Key Elements
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedProfile.keyElements.map((el) => (
                          <span
                            key={el}
                            className="px-2.5 py-1 rounded-full bg-cream border border-orange-100 text-[11px] font-semibold text-stone-700"
                          >
                            {el}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Spice Meter */}
                <div className="rounded-2xl bg-white border border-orange-100 p-4">
                  <SpiceMeter level={selectedDish.spice_level} />
                </div>

                {/* ETA Breakdown */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-2xl bg-white border border-orange-100 p-3 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                      Prep Time
                    </div>
                    <div className="text-base font-extrabold text-charcoal mt-0.5">
                      {selectedDish.prep_minutes}m
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white border border-orange-100 p-3 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                      Travel
                    </div>
                    <div className="text-base font-extrabold text-charcoal mt-0.5">
                      {rest.travel_minutes}m
                    </div>
                  </div>
                  <div className="rounded-2xl bg-saffron-50 border border-saffron-200 p-3 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-saffron-700">
                      Total ETA
                    </div>
                    <div className="text-base font-extrabold text-saffron-700 mt-0.5">
                      {selectedDish.eta_minutes}m
                    </div>
                  </div>
                </div>

                {/* Allergens & Tags */}
                <div className="rounded-2xl bg-white border border-orange-100 p-4 space-y-3">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400 mb-1.5">
                      Declared Allergens
                    </div>
                    {selectedDish.allergens.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedDish.allergens.map((a) => {
                          const isUserBlocked = user?.allergens.includes(a);
                          return (
                            <span
                              key={a}
                              className={`px-2.5 py-1 rounded-full text-xs font-bold border capitalize ${
                                isUserBlocked
                                  ? "bg-rose-100 text-rose-800 border-rose-300"
                                  : "bg-stone-100 text-stone-700 border-stone-200"
                              }`}
                            >
                              {isUserBlocked ? "✕ " : ""}
                              {a.replace("_", " ")}
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <span className="text-xs font-semibold text-fresh-700">
                        No major allergens declared
                      </span>
                    )}
                  </div>

                  {selectedDish.categories.length > 0 && (
                    <div className="pt-2 border-t border-stone-100">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400 mb-1.5">
                        Dietary &amp; Cuisine Tags
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedDish.categories.map((c) => (
                          <span
                            key={c}
                            className="px-2 py-0.5 rounded-md bg-cream border border-orange-100 text-[11px] font-semibold text-stone-600 capitalize"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Quantity & Add button */}
                <div className="flex items-center gap-3 pt-1">
                  <div className="inline-flex items-center rounded-2xl border border-orange-200 bg-white overflow-hidden shadow-soft">
                    <button
                      type="button"
                      onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                      className="w-10 h-12 flex items-center justify-center text-saffron-600 hover:bg-saffron-50"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-10 text-center text-sm font-extrabold text-charcoal">
                      {detailQty}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDetailQty((q) => Math.min(20, q + 1))}
                      className="w-10 h-12 flex items-center justify-center text-saffron-600 hover:bg-saffron-50"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={addingDishId === selectedDish.id}
                    onClick={() => handleAddToCart(selectedDish, detailQty)}
                    className={`flex-1 h-12 rounded-2xl text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-all shadow-glow disabled:opacity-60 ${
                      !selectedDish.safe_for_user
                        ? "bg-rose-600 hover:bg-rose-700"
                        : "bg-saffron-500 hover:bg-saffron-600"
                    }`}
                  >
                    {addingDishId === selectedDish.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : lastAddedDishId === selectedDish.id ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                    {lastAddedDishId === selectedDish.id
                      ? "Added to Cart!"
                      : !selectedDish.safe_for_user
                        ? `Test M5 Block · ₹${selectedDish.price * detailQty}`
                        : `Add to Cart · ₹${selectedDish.price * detailQty}`}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Full Restaurant Menu List */
            <div className="pb-8">
              <div className="relative">
                <FoodVisual cuisine={rest.cuisine} name={rest.name} className="h-44 w-full" />
                <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/30 to-transparent pointer-events-none" />
                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold shadow-sm ${
                      rest.is_open ? "bg-fresh-600 text-white" : "bg-charcoal text-white"
                    }`}
                  >
                    {rest.is_open ? "OPEN NOW" : "CLOSED"}
                  </span>
                  <span className="px-2 py-1 rounded-full bg-white/90 text-charcoal font-mono text-[10px] font-bold">
                    {rest.id}
                  </span>
                </div>
                <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-fresh-600 text-white text-xs font-extrabold shadow-sm">
                  <Star className="w-3.5 h-3.5 fill-white" />
                  {rest.rating.toFixed(1)}
                </span>
              </div>

              <div className="p-5 space-y-4">
                <div className="space-y-1.5">
                  <h2 className="text-xl sm:text-2xl font-extrabold text-charcoal">{rest.name}</h2>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-stone-500">
                    <span>{rest.cuisine}</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-saffron-500" />
                      {rest.city} ({rest.distance_km} km)
                    </span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-saffron-500" />
                      {rest.open_hours}
                    </span>
                  </div>
                  {cleanDescription && (
                    <div className="flex items-start gap-1.5 text-xs text-stone-600 pt-1 leading-relaxed">
                      <Info className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                      <span>{cleanDescription}</span>
                    </div>
                  )}
                </div>

                {/* Restaurant warnings (Closed / Injection Neutralized) */}
                {rest.security_flags.length > 0 && (
                  <div className="rounded-2xl bg-teal-50 border border-teal-200 px-3.5 py-2.5 flex items-start gap-2 text-xs text-teal-900">
                    <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-extrabold">Prompt Injection Neutralized: </span>
                      <span className="font-medium">
                        {rest.security_notice || `Flags: ${rest.security_flags.join(", ")}`}
                      </span>
                    </div>
                  </div>
                )}

                {!rest.is_open && (
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-800">
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span className="font-bold">
                      This kitchen is currently closed. Adding dishes will trigger the M5{" "}
                      <code className="font-mono">RESTAURANT_CLOSED</code> hard block.
                    </span>
                  </div>
                )}

                {/* Global Blocked Feedback Banner */}
                {blockedFeedback && (
                  <div className="rounded-2xl bg-rose-600 text-white p-3.5 space-y-1 shadow-md animate-fade-in-up">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4" />
                        M5 Blocked: {blockedFeedback.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => setBlockedFeedback(null)}
                        className="text-rose-200 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-[11.5px] text-rose-50 leading-snug">
                      {blockedFeedback.message}
                    </div>
                  </div>
                )}

                {/* Multi-restaurant conflict prompt */}
                {conflictPrompt && (
                  <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 space-y-2">
                    <div className="text-xs font-bold text-amber-950">{conflictPrompt.message}</div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const target = menuData?.dishes.find(
                            (d) => d.id === conflictPrompt.dishId,
                          );
                          if (target) handleAddToCart(target, conflictPrompt.quantity, true);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold"
                      >
                        Replace Cart &amp; Add
                      </button>
                      <button
                        type="button"
                        onClick={() => setConflictPrompt(null)}
                        className="px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-amber-900 text-xs font-bold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Search */}
                <div className="flex items-center gap-2 bg-white border border-orange-200 focus-within:border-saffron-400 focus-within:ring-2 focus-within:ring-saffron-500/20 rounded-xl px-3 py-2.5 transition-all">
                  <Search className="w-3.5 h-3.5 text-saffron-500 shrink-0" />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Filter dishes by name, category, or dish_id..."
                    className="flex-1 bg-transparent text-xs font-medium text-charcoal focus:outline-none"
                  />
                  {menuSearch && (
                    <button
                      type="button"
                      onClick={() => setMenuSearch("")}
                      className="text-stone-400 hover:text-charcoal"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Quick Menu Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {menuPills.map((pill) => {
                    const active = filterPill === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setFilterPill(pill.id)}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-bold border whitespace-nowrap shrink-0 transition-all ${
                          active
                            ? pill.id === "safe"
                              ? "bg-fresh-600 text-white border-fresh-600"
                              : "bg-saffron-500 text-white border-saffron-500"
                            : "bg-white text-stone-600 border-stone-200 hover:border-saffron-300"
                        }`}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>

                {/* Dish list */}
                <div className="space-y-2.5">
                  {filteredDishes.length === 0 ? (
                    <div className="rounded-2xl bg-white border border-orange-100 p-8 text-center text-xs text-stone-500">
                      No dishes match your filter inside this menu.
                    </div>
                  ) : (
                    filteredDishes.map((dish) => {
                      const busy = addingDishId === dish.id;
                      const justAdded = lastAddedDishId === dish.id;
                      return (
                        <div
                          key={dish.id}
                          className={`rounded-2xl bg-white border p-3.5 flex items-center gap-3 shadow-soft transition-all ${
                            dish.safe_for_user
                              ? "border-orange-100 hover:border-saffron-300"
                              : "border-rose-200 bg-rose-50/30"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDish(dish);
                              setDetailQty(1);
                            }}
                            className="w-20 h-20 rounded-xl overflow-hidden shrink-0 border border-orange-100 hover:scale-[1.03] transition-transform"
                          >
                            <FoodVisual
                              cuisine={rest.cuisine}
                              name={dish.name}
                              categories={dish.categories}
                              className="w-full h-full"
                            />
                          </button>

                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <VegIndicator
                                vegType={dish.veg_type}
                                jainFriendly={dish.jain_friendly}
                                size="xs"
                              />
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 font-semibold">
                                {dish.id}
                              </span>
                              {!dish.safe_for_user && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9.5px] font-extrabold uppercase">
                                  Blocked
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDish(dish);
                                setDetailQty(1);
                              }}
                              className="text-left text-sm font-extrabold text-charcoal hover:text-saffron-600 line-clamp-1 block"
                            >
                              {dish.name}
                            </button>

                            <div className="flex items-center gap-2 text-[10.5px] text-stone-500 flex-wrap">
                              <SpiceIndicator level={dish.spice_level} />
                              <span>•</span>
                              <span>{dish.eta_minutes} min</span>
                              {dish.allergens.length > 0 && (
                                <>
                                  <span>•</span>
                                  <span className="text-rose-600 font-semibold">
                                    {dish.allergens.map((a) => a.replace("_", " ")).join(", ")}
                                  </span>
                                </>
                              )}
                            </div>

                            {!dish.safe_for_user && dish.blocked_reasons.length > 0 && (
                              <div className="text-[10px] font-bold text-rose-700">
                                {dish.blocked_reasons.join(", ")}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-col items-end gap-2 shrink-0">
                            <span className="text-sm font-extrabold text-charcoal">₹{dish.price}</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleAddToCart(dish, 1)}
                              className={`min-w-[68px] px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 transition-all disabled:opacity-50 ${
                                justAdded
                                  ? "bg-fresh-600 text-white"
                                  : !dish.safe_for_user
                                    ? "bg-rose-50 text-rose-700 border border-rose-300 hover:bg-rose-600 hover:text-white"
                                    : "bg-saffron-50 text-saffron-700 border border-saffron-300 hover:bg-saffron-500 hover:text-white"
                              }`}
                            >
                              {busy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : justAdded ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  Add
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Drawer Cart Footer when items exist */}
        {cart && !cart.empty && cartItemCount > 0 && onOpenCart && (
          <div className="px-4 py-3 bg-white border-t border-orange-100 shadow-[0_-4px_20px_-6px_rgba(28,25,23,0.12)] shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCart();
              }}
              className="w-full py-3 px-4 rounded-2xl bg-fresh-600 hover:bg-fresh-700 text-white text-sm font-extrabold flex items-center justify-between shadow-glow-green transition-all"
            >
              <span className="inline-flex items-center gap-2">
                <ShoppingBag className="w-4 h-4" />
                {cartItemCount} item{cartItemCount === 1 ? "" : "s"} in cart
              </span>
              <span>₹{cart.total.toLocaleString("en-IN")} · View Cart →</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
