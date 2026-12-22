"use client";

import { useState } from "react";
import {
  ArrowRight,
  Clock,
  Flame,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Zap,
} from "lucide-react";
import type {
  CatalogRestaurant,
  CatalogSampleDish,
  SuggestionsResponse,
  UserProfile,
} from "@/lib/types";
import { CATEGORY_PILLS, FoodVisual } from "./FoodVisual";
import { RestaurantCard } from "./RestaurantCard";
import { SpiceIndicator, VegIndicator } from "./VegBadge";

export interface TrendingDishEntry {
  dish: CatalogSampleDish;
  restaurantId: string;
  restaurantName: string;
  restaurantCuisine: string;
  isOpen: boolean;
}

export function DiscoverView({
  user,
  suggestions,
  restaurants,
  loadingCatalog,
  onSelectRestaurant,
  onOpenBrowseWithFilter,
  onAskGenie,
  onQuickAddDish,
  onReorderUsual,
  onOpenProfile,
}: {
  user: UserProfile | null;
  suggestions: SuggestionsResponse | null;
  restaurants: CatalogRestaurant[];
  loadingCatalog: boolean;
  onSelectRestaurant: (restaurantId: string, focusDishId?: string) => void;
  onOpenBrowseWithFilter: (opts: { q?: string; cuisine?: string }) => void;
  onAskGenie: (prompt?: string) => void;
  onQuickAddDish: (dishId: string, restaurantId: string) => void;
  onReorderUsual: (usual: SuggestionsResponse["usuals"][number]) => void;
  onOpenProfile: () => void;
}) {
  const [heroQuery, setHeroQuery] = useState("");

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onOpenBrowseWithFilter({ q: heroQuery.trim() || undefined });
  };

  // Extract trending safe dishes across live restaurants
  const trendingDishes: TrendingDishEntry[] = [];
  const seenDishIds = new Set<string>();
  for (const r of restaurants) {
    if (!r.is_open) continue;
    for (const d of r.sample_safe_dishes.slice(0, 2)) {
      if (seenDishIds.has(d.id)) continue;
      seenDishIds.add(d.id);
      trendingDishes.push({
        dish: d,
        restaurantId: r.id,
        restaurantName: r.name,
        restaurantCuisine: r.cuisine,
        isOpen: r.is_open,
      });
    }
  }
  trendingDishes.sort((a, b) => b.dish.rating - a.dish.rating);
  const topTrendingDishes = trendingDishes.slice(0, 8);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8 animate-fade-in-up">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#F97316] via-[#FB923C] to-[#FDBA74] p-6 sm:p-8 lg:p-10 text-white shadow-card">
        {/* Decorative background blobs */}
        <div className="absolute -top-16 -right-16 w-72 h-72 rounded-full bg-white/15 blur-2xl pointer-events-none" />
        <div className="absolute -bottom-24 left-1/3 w-80 h-80 rounded-full bg-orange-900/15 blur-3xl pointer-events-none" />

        <div className="relative grid lg:grid-cols-[1.25fr_0.75fr] gap-8 items-center">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm border border-white/25 text-xs font-extrabold tracking-wide">
                <Sparkles className="w-3.5 h-3.5" />
                AI Food Concierge · MCP Powered
              </span>
              {user && (
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-charcoal/25 hover:bg-charcoal/35 backdrop-blur-sm text-xs font-bold transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-200" />
                  {user.diet.toUpperCase()} Shield · {user.city}
                </button>
              )}
            </div>

            <div className="space-y-2">
              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold leading-[1.1] tracking-tight">
                {suggestions?.time_of_day?.label_hinglish
                  ? suggestions.time_of_day.label_hinglish
                  : "Craving something delicious?"}
              </h1>
              <p className="text-sm sm:text-base text-orange-50/95 max-w-xl font-medium">
                Order from top-rated kitchens across{" "}
                <strong>{user?.city ?? "Bengaluru"}</strong> with deterministic allergen &amp; diet
                guardrails, Hinglish AI ordering, and live SSE delivery tracking.
              </p>
            </div>

            {/* Instant Search Bar */}
            <form
              onSubmit={handleHeroSearch}
              className="flex flex-col sm:flex-row gap-2.5 max-w-2xl"
            >
              <div className="flex-1 flex items-center gap-2.5 bg-white rounded-2xl px-4 py-3 text-charcoal shadow-lg focus-within:ring-4 focus-within:ring-white/35 transition-all">
                <Search className="w-4 h-4 text-saffron-500 shrink-0" />
                <input
                  type="text"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder='Search biryani, masala dosa, spicy veg, "chilli paneer"...'
                  className="flex-1 bg-transparent text-sm font-medium placeholder:text-stone-400 focus:outline-none min-w-0"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-charcoal hover:bg-stone-800 text-white text-xs font-extrabold transition-colors shrink-0"
                >
                  Search
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  onAskGenie(
                    heroQuery.trim()
                      ? `Find me safe ${heroQuery.trim()} in ${user?.city ?? "Bengaluru"}`
                      : undefined,
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-charcoal hover:bg-stone-800 text-white text-sm font-extrabold shadow-lg transition-all active:scale-[0.99] shrink-0"
              >
                <Sparkles className="w-4 h-4 text-saffron-400" />
                Ask Genie to Order
              </button>
            </form>

            {/* Quick Location & Guardrail pills */}
            {user && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-orange-50/90">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  Delivering to <span className="underline decoration-white/50">{user.city}</span>
                </span>
                {user.allergens.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Blocking: {user.allergens.map((a) => a.replace("_", " ")).join(", ")}
                  </span>
                )}
                {user.budget && <span>Budget cap: ₹{user.budget}</span>}
              </div>
            )}
          </div>

          {/* Right side editorial artwork card */}
          <div className="hidden lg:grid grid-cols-2 gap-3">
            <div className="rounded-2xl overflow-hidden shadow-xl border-2 border-white/40 bg-white -rotate-2 hover:rotate-0 transition-transform duration-300">
              <FoodVisual visual="biryani" className="h-28 w-full" showTag />
            </div>
            <div className="rounded-2xl overflow-hidden shadow-xl border-2 border-white/40 bg-white translate-y-4 rotate-2 hover:rotate-0 transition-transform duration-300">
              <FoodVisual visual="south-indian" className="h-28 w-full" showTag />
            </div>
            <div className="rounded-2xl overflow-hidden shadow-xl border-2 border-white/40 bg-white -translate-y-1 rotate-1 hover:rotate-0 transition-transform duration-300">
              <FoodVisual visual="chaat" className="h-28 w-full" showTag />
            </div>
            <div className="rounded-2xl overflow-hidden shadow-xl border-2 border-white/40 bg-white translate-y-3 -rotate-1 hover:rotate-0 transition-transform duration-300">
              <FoodVisual visual="desserts" className="h-28 w-full" showTag />
            </div>
          </div>
        </div>
      </section>

      {/* Food Category Pills */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg sm:text-xl font-extrabold text-charcoal tracking-tight">
            What&apos;s on your mind?
          </h2>
          <button
            type="button"
            onClick={() => onOpenBrowseWithFilter({})}
            className="text-xs font-extrabold text-saffron-600 hover:text-saffron-700 inline-flex items-center gap-1"
          >
            View all kitchens <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-2 -mx-1 px-1">
          {CATEGORY_PILLS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() =>
                onOpenBrowseWithFilter({
                  cuisine: cat.cuisine,
                  q: cat.query,
                })
              }
              className="group shrink-0 w-24 sm:w-28 flex flex-col items-center gap-2 p-2 rounded-2xl bg-white border border-orange-100 hover:border-saffron-300 hover:shadow-card-hover transition-all"
            >
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden ring-2 ring-orange-100 group-hover:ring-saffron-400 transition-all">
                <FoodVisual visual={cat.visual} className="w-full h-full" />
              </div>
              <span className="text-xs font-bold text-charcoal group-hover:text-saffron-600 transition-colors whitespace-nowrap">
                {cat.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Personalized Time-of-Day + Past Order Usuals (/api/suggestions) */}
      {suggestions && (
        <section className="grid lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 rounded-2xl bg-white border border-orange-100 shadow-soft p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-saffron-100 text-saffron-600 flex items-center justify-center">
                  <Sun className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-charcoal">
                    {suggestions.time_of_day.label} Smart Picks
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    Personalized for {user?.city ?? "your city"} · {suggestions.time_of_day.hour_ist}:00 IST
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-fresh-50 border border-fresh-100 text-fresh-700 text-[10px] font-extrabold uppercase tracking-wider">
                Live Suggestions
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {suggestions.time_of_day.suggested_queries.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onOpenBrowseWithFilter({ q })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-saffron-50 hover:bg-saffron-100 border border-saffron-200 text-saffron-800 text-xs font-bold capitalize transition-colors"
                >
                  <Flame className="w-3.5 h-3.5 text-saffron-500" />
                  {q}
                </button>
              ))}
              {suggestions.time_of_day.preferred_cuisines.slice(0, 3).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onOpenBrowseWithFilter({ cuisine: c })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 text-xs font-bold transition-colors"
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-white border border-orange-100 shadow-soft p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-fresh-100 text-fresh-700 flex items-center justify-center">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-charcoal">Order Your Usual</h3>
                  <p className="text-[11px] text-stone-500">1-click reorder from past orders</p>
                </div>
              </div>
            </div>

            {suggestions.usuals.length === 0 ? (
              <div className="rounded-xl bg-cream border border-orange-100 px-3.5 py-4 text-xs text-stone-600 flex items-center justify-between gap-3">
                <span>No past orders on this profile yet. Try Genie for a guarded quick order!</span>
                <button
                  type="button"
                  onClick={() =>
                    onAskGenie(
                      `Order something spicy under ₹300 in ${user?.city ?? "Bengaluru"}`,
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-saffron-500 hover:bg-saffron-600 text-white text-[11px] font-extrabold shrink-0"
                >
                  Try Genie
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {suggestions.usuals.slice(0, 2).map((u) => {
                  const first = u.items[0];
                  return (
                    <div
                      key={u.order_id}
                      className="rounded-xl border border-stone-200 bg-cream/60 px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-charcoal truncate">
                          {first ? `${first.quantity}× ${first.name}` : "Past order"}
                          {u.items.length > 1 ? ` +${u.items.length - 1}` : ""}
                        </div>
                        <div className="text-[10.5px] text-stone-500 truncate">
                          {u.restaurant_name} · ₹{u.total}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onReorderUsual(u)}
                        className="px-3 py-1.5 rounded-lg bg-fresh-600 hover:bg-fresh-700 text-white text-[11px] font-extrabold shrink-0 transition-colors"
                      >
                        Reorder
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Popular Restaurants */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-charcoal tracking-tight">
              Popular Restaurants in {user?.city ?? "Bengaluru"}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Live SQLite catalog filtered by your{" "}
              <strong className="text-fresh-700">{user?.diet ?? "veg"}</strong> safety profile
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenBrowseWithFilter({})}
            className="text-xs font-extrabold text-saffron-600 hover:text-saffron-700 inline-flex items-center gap-1"
          >
            Filter &amp; Explore <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {loadingCatalog ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-2xl overflow-hidden bg-white border border-orange-100">
                <div className="h-36 skeleton-shimmer" />
                <div className="p-3.5 space-y-2">
                  <div className="h-4 w-2/3 rounded skeleton-shimmer" />
                  <div className="h-3 w-1/2 rounded skeleton-shimmer" />
                </div>
              </div>
            ))}
          </div>
        ) : restaurants.length === 0 ? (
          <div className="rounded-2xl bg-white border border-orange-100 p-8 text-center space-y-2">
            <div className="text-sm font-extrabold text-charcoal">
              No matching restaurants found in {user?.city}
            </div>
            <p className="text-xs text-stone-500">
              Try switching city or adjusting your diet/allergen filters in Browse or Profile.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {restaurants.slice(0, 8).map((r) => (
              <RestaurantCard
                key={r.id}
                restaurant={r}
                onSelect={(id) => onSelectRestaurant(id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Trending Safe Dishes */}
      {topTrendingDishes.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-charcoal tracking-tight">
                Trending Safe Dishes
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Verified safe for your profile · Every action keyed by{" "}
                <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-orange-200 text-saffron-700 text-[10.5px]">
                  dish_id
                </code>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {topTrendingDishes.map(({ dish, restaurantId, restaurantName, restaurantCuisine }) => (
              <div
                key={dish.id}
                className="group bg-white rounded-2xl border border-orange-100 overflow-hidden shadow-soft hover:shadow-card-hover transition-all flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => onSelectRestaurant(restaurantId, dish.id)}
                  className="text-left block relative overflow-hidden"
                >
                  <FoodVisual
                    cuisine={restaurantCuisine}
                    name={dish.name}
                    categories={dish.categories}
                    className="h-28 w-full group-hover:scale-105 transition-transform duration-300"
                  />
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-charcoal/70 text-white font-mono text-[9.5px] font-semibold">
                    {dish.id}
                  </span>
                  <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-fresh-600 text-white text-[10px] font-extrabold">
                    <Star className="w-2.5 h-2.5 fill-white" />
                    {dish.rating.toFixed(1)}
                  </span>
                </button>

                <div className="p-3.5 flex-1 flex flex-col gap-2">
                  <div className="space-y-1">
                    <div className="flex items-start gap-1.5">
                      <div className="mt-0.5">
                        <VegIndicator
                          vegType={dish.veg_type}
                          jainFriendly={dish.jain_friendly}
                          size="xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectRestaurant(restaurantId, dish.id)}
                        className="text-left text-xs font-extrabold text-charcoal leading-snug line-clamp-2 hover:text-saffron-600"
                      >
                        {dish.name}
                      </button>
                    </div>
                    <p className="text-[11px] text-stone-500 truncate">{restaurantName}</p>
                  </div>

                  <div className="flex items-center gap-2 text-[10.5px] text-stone-500">
                    <SpiceIndicator level={dish.spice_level} />
                    <span>•</span>
                    <span className="inline-flex items-center gap-0.5">
                      <Clock className="w-3 h-3 text-saffron-500" />
                      {dish.eta_minutes}m
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 mt-auto border-t border-stone-100">
                    <span className="text-sm font-extrabold text-charcoal">₹{dish.price}</span>
                    <button
                      type="button"
                      onClick={() => onQuickAddDish(dish.id, restaurantId)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-saffron-50 hover:bg-saffron-500 text-saffron-700 hover:text-white border border-saffron-200 hover:border-saffron-500 text-xs font-extrabold transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Judge-Friendly Capability Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4 pb-2">
        <div className="rounded-2xl bg-white border border-orange-100 p-4 flex items-start gap-3 shadow-soft">
          <div className="w-10 h-10 rounded-xl bg-fresh-100 text-fresh-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-extrabold text-charcoal">M5 Safety Guardrails</h4>
            <p className="text-xs text-stone-500 mt-0.5">
              Hard backend blocks for allergens, strict diet hierarchy, closed kitchens &amp; &gt; ₹2,000 confirmation.
            </p>
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-orange-100 p-4 flex items-start gap-3 shadow-soft">
          <div className="w-10 h-10 rounded-xl bg-saffron-100 text-saffron-700 flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-extrabold text-charcoal">Remote /mcp Tool Traces</h4>
            <p className="text-xs text-stone-500 mt-0.5">
              Inspect every Streamable HTTP MCP call, latency in ms, and sanitized JSON payload inside Genie.
            </p>
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-orange-100 p-4 flex items-start gap-3 shadow-soft">
          <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-extrabold text-charcoal">Real-Time SSE Tracking</h4>
            <p className="text-xs text-stone-500 mt-0.5">
              Live 5-step order simulation streamed over Server-Sent Events with live ETA countdown &amp; cancellation.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
