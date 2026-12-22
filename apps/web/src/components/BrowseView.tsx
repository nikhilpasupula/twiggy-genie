"use client";

import { useEffect, useState } from "react";
import {
  Clock,
  Filter,
  Flame,
  MapPin,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { fetchRestaurants } from "@/lib/api";
import {
  CITIES,
  type CatalogRestaurant,
  type City,
  type Diet,
  type UserProfile,
} from "@/lib/types";
import { CATEGORY_PILLS } from "./FoodVisual";
import { RestaurantCard } from "./RestaurantCard";

const DIET_OPTIONS: Array<{ value: Diet | ""; label: string; dot?: string }> = [
  { value: "", label: "Profile Default" },
  { value: "jain", label: "Jain", dot: "bg-teal-600" },
  { value: "veg", label: "Veg", dot: "bg-fresh-600" },
  { value: "eggetarian", label: "Egg", dot: "bg-amber-500" },
  { value: "nonveg", label: "Non-Veg", dot: "bg-rose-600" },
];

type SpicePreset = "" | "mild" | "medium" | "fiery";

export function BrowseView({
  token,
  user,
  initialQuery = "",
  initialCuisine = "",
  onSelectRestaurant,
  onAskGenie,
}: {
  token: string | null;
  user: UserProfile | null;
  initialQuery?: string;
  initialCuisine?: string;
  onSelectRestaurant: (restaurantId: string, focusDishId?: string) => void;
  onAskGenie: (prompt: string) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [city, setCity] = useState<City>(user?.city ?? "Bengaluru");
  const [cuisine, setCuisine] = useState(initialCuisine);
  const [diet, setDiet] = useState<Diet | "">("");
  const [maxPrice, setMaxPrice] = useState<string>("");
  const [minRating, setMinRating] = useState<string>("");
  const [maxEta, setMaxEta] = useState<string>("");
  const [spicePreset, setSpicePreset] = useState<SpicePreset>("");
  const [openOnly, setOpenOnly] = useState(false);
  const [sortBy, setSortBy] = useState<
    "relevance" | "rating" | "eta" | "price_asc" | "price_desc"
  >("relevance");

  const [restaurants, setRestaurants] = useState<CatalogRestaurant[]>([]);
  const [totalFound, setTotalFound] = useState(0);
  const [safetyNote, setSafetyNote] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setCuisine(initialCuisine);
  }, [initialCuisine]);

  useEffect(() => {
    if (user?.city) setCity(user.city);
  }, [user?.city]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const spiceBounds =
          spicePreset === "mild"
            ? { spice_max: 1 }
            : spicePreset === "medium"
              ? { spice_min: 2, spice_max: 3 }
              : spicePreset === "fiery"
                ? { spice_min: 4 }
                : {};

        const res = await fetchRestaurants(
          {
            q: query.trim() || undefined,
            city,
            cuisine: cuisine || undefined,
            diet: diet || undefined,
            max_price: maxPrice ? Number(maxPrice) : undefined,
            min_rating: minRating ? Number(minRating) : undefined,
            max_eta: maxEta ? Number(maxEta) : undefined,
            ...spiceBounds,
            include_closed: !openOnly,
            sort_by: sortBy,
            limit: 30,
          },
          token,
        );
        if (!cancelled) {
          setRestaurants(res.restaurants);
          setTotalFound(res.total_found);
          setSafetyNote(res.safety_filtered_note);
        }
      } catch (err) {
        if (!cancelled) {
          console.error("[browse] search failed:", err);
          setRestaurants([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [token, query, city, cuisine, diet, maxPrice, minRating, maxEta, spicePreset, openOnly, sortBy]);

  const resetFilters = () => {
    setQuery("");
    setCuisine("");
    setDiet("");
    setMaxPrice("");
    setMinRating("");
    setMaxEta("");
    setSpicePreset("");
    setOpenOnly(false);
    setSortBy("relevance");
  };

  const activeChips: Array<{ id: string; label: string; clear: () => void }> = [];
  if (query.trim()) activeChips.push({ id: "q", label: `"${query.trim()}"`, clear: () => setQuery("") });
  if (cuisine) activeChips.push({ id: "cuisine", label: cuisine, clear: () => setCuisine("") });
  if (diet) activeChips.push({ id: "diet", label: `Diet: ${diet.toUpperCase()}`, clear: () => setDiet("") });
  if (maxPrice) activeChips.push({ id: "price", label: `≤ ₹${maxPrice}`, clear: () => setMaxPrice("") });
  if (minRating) activeChips.push({ id: "rating", label: `${minRating}+ ★`, clear: () => setMinRating("") });
  if (maxEta) activeChips.push({ id: "eta", label: `≤ ${maxEta} min`, clear: () => setMaxEta("") });
  if (spicePreset) activeChips.push({ id: "spice", label: `Spice: ${spicePreset}`, clear: () => setSpicePreset("") });
  if (openOnly) activeChips.push({ id: "open", label: "Open Now", clear: () => setOpenOnly(false) });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5 animate-fade-in-up pb-24">
      {/* Header & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-charcoal tracking-tight">
            Explore Restaurants &amp; Dishes
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
            {loading
              ? "Searching live catalog..."
              : `${totalFound} restaurant${totalFound === 1 ? "" : "s"} in ${city} · Click any kitchen or dish to inspect M5 guardrails`}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onAskGenie(
              query.trim()
                ? `Recommend safe ${query.trim()} options in ${city}${maxPrice ? ` under ₹${maxPrice}` : ""}${maxEta ? ` within ${maxEta} mins` : ""}`
                : `Suggest top rated safe restaurants in ${city}${cuisine ? ` for ${cuisine}` : ""}`,
            )
          }
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-charcoal hover:bg-stone-800 text-white text-xs font-extrabold shadow-soft transition-all shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5 text-saffron-400" />
          Ask Genie with these filters
        </button>
      </div>

      {/* Filter Bar Card */}
      <div className="bg-white rounded-2xl border border-orange-100 shadow-soft p-4 space-y-3.5">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_auto] gap-3">
          {/* Search input */}
          <div className="flex items-center gap-2 bg-cream border border-orange-200/80 focus-within:border-saffron-400 focus-within:ring-2 focus-within:ring-saffron-500/20 rounded-xl px-3.5 py-2.5 transition-all">
            <Search className="w-4 h-4 text-saffron-500 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Search restaurant, dish, or Hinglish ("teekha paneer", "biryani")...'
              className="flex-1 bg-transparent text-sm text-charcoal placeholder:text-stone-400 focus:outline-none min-w-0"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="text-stone-400 hover:text-charcoal"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* 6-City Switcher */}
          <div className="inline-flex items-center gap-1.5 bg-cream border border-orange-200/80 rounded-xl px-3 py-2">
            <MapPin className="w-4 h-4 text-saffron-500 shrink-0" />
            <select
              value={city}
              onChange={(e) => setCity(e.target.value as City)}
              className="bg-transparent text-xs font-extrabold text-charcoal focus:outline-none pr-1"
              aria-label="Filter by city"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Sort */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="bg-cream border border-orange-200/80 rounded-xl px-3 py-2 text-xs font-extrabold text-charcoal focus:outline-none"
            aria-label="Sort restaurants"
          >
            <option value="relevance">Sort: Relevance</option>
            <option value="rating">Sort: Rating (High → Low)</option>
            <option value="eta">Sort: Fastest ETA</option>
            <option value="price_asc">Sort: Price (Low → High)</option>
            <option value="price_desc">Sort: Price (High → Low)</option>
          </select>
        </div>

        {/* Diet + Price + Rating + ETA + Spice + Open Now controls */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100">
          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-stone-400 mr-1">
            <Filter className="w-3 h-3" /> Filters
          </span>

          {/* Diet Pills */}
          {DIET_OPTIONS.map((opt) => {
            const active = diet === opt.value;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => setDiet(opt.value)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  active
                    ? "bg-saffron-500 text-white border-saffron-500 shadow-sm"
                    : "bg-white text-stone-600 border-stone-200 hover:border-saffron-300"
                }`}
              >
                {opt.dot && (
                  <span
                    className={`w-2 h-2 rounded-full ${active ? "bg-white" : opt.dot}`}
                  />
                )}
                {opt.label}
              </button>
            );
          })}

          <div className="h-5 w-px bg-stone-200 mx-1 hidden sm:block" />

          {/* Max ETA */}
          <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-stone-200 bg-white text-stone-700 text-xs font-bold">
            <Clock className="w-3 h-3 text-saffron-500 shrink-0" />
            <select
              value={maxEta}
              onChange={(e) => setMaxEta(e.target.value)}
              className="bg-transparent focus:outline-none text-xs font-bold"
              aria-label="Maximum delivery ETA"
            >
              <option value="">Any ETA</option>
              <option value="25">Under 25 min</option>
              <option value="35">Under 35 min</option>
              <option value="45">Under 45 min</option>
              <option value="60">Under 60 min</option>
            </select>
          </label>

          {/* Max Price */}
          <select
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="px-3 py-1.5 rounded-full text-xs font-bold border border-stone-200 bg-white text-stone-700 focus:outline-none"
            aria-label="Maximum dish price"
          >
            <option value="">Any Price</option>
            <option value="200">Under ₹200</option>
            <option value="300">Under ₹300</option>
            <option value="450">Under ₹450</option>
            <option value="600">Under ₹600</option>
          </select>

          {/* Min Rating */}
          <select
            value={minRating}
            onChange={(e) => setMinRating(e.target.value)}
            className="px-3 py-1.5 rounded-full text-xs font-bold border border-stone-200 bg-white text-stone-700 focus:outline-none"
            aria-label="Minimum restaurant rating"
          >
            <option value="">Any Rating</option>
            <option value="4.0">4.0+ Stars</option>
            <option value="4.3">4.3+ Stars</option>
            <option value="4.5">4.5+ Stars</option>
          </select>

          {/* Spice level */}
          <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-stone-200 bg-white text-stone-700 text-xs font-bold">
            <Flame className="w-3 h-3 text-orange-500 shrink-0" />
            <select
              value={spicePreset}
              onChange={(e) => setSpicePreset(e.target.value as SpicePreset)}
              className="bg-transparent focus:outline-none text-xs font-bold"
              aria-label="Spice level filter"
            >
              <option value="">Any Spice</option>
              <option value="mild">Mild (0–1)</option>
              <option value="medium">Medium (2–3)</option>
              <option value="fiery">Fiery (4–5)</option>
            </select>
          </label>

          {/* Open Now toggle */}
          <button
            type="button"
            onClick={() => setOpenOnly((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition-all ${
              openOnly
                ? "bg-fresh-600 text-white border-fresh-600"
                : "bg-white text-stone-600 border-stone-200 hover:border-fresh-400"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${openOnly ? "bg-white" : "bg-fresh-600"}`}
            />
            Open Now
          </button>

          {activeChips.length > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-saffron-600 hover:text-saffron-700"
            >
              <RotateCcw className="w-3 h-3" />
              Reset all
            </button>
          )}
        </div>

        {/* Active filter pills */}
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={chip.clear}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-saffron-50 border border-saffron-200 text-saffron-800 text-[11px] font-bold hover:bg-saffron-100 transition-colors"
              >
                <span>{chip.label}</span>
                <X className="w-3 h-3" />
              </button>
            ))}
          </div>
        )}

        {/* Cuisine Quick Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setCuisine("")}
            className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 border transition-colors ${
              cuisine === ""
                ? "bg-charcoal text-white border-charcoal"
                : "bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100"
            }`}
          >
            All Cuisines
          </button>
          {CATEGORY_PILLS.filter((c) => Boolean(c.cuisine)).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCuisine(c.cuisine ?? "")}
              className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 border transition-colors ${
                cuisine === c.cuisine
                  ? "bg-charcoal text-white border-charcoal"
                  : "bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Safety Filter Note */}
      {safetyNote && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span className="font-semibold">{safetyNote}</span>
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="rounded-2xl overflow-hidden bg-white border border-orange-100">
              <div className="h-36 skeleton-shimmer" />
              <div className="p-3.5 space-y-2.5">
                <div className="h-4 w-2/3 rounded skeleton-shimmer" />
                <div className="h-3 w-1/2 rounded skeleton-shimmer" />
                <div className="h-5 w-full rounded skeleton-shimmer" />
              </div>
            </div>
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <div className="rounded-3xl bg-white border border-orange-100 p-12 text-center space-y-3 shadow-soft">
          <div className="text-base font-extrabold text-charcoal">
            No restaurants matched those exact filters
          </div>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            Your active M5 safety profile ({user?.diet.toUpperCase()}
            {user?.allergens.length ? ` · No ${user.allergens.join(", ")}` : ""}) is always applied.
            Try clearing a filter or asking Genie for alternatives.
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-xs font-extrabold"
            >
              Reset Filters
            </button>
            <button
              type="button"
              onClick={() => onAskGenie(`Find safe alternatives in ${city}`)}
              className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-charcoal text-xs font-extrabold"
            >
              Ask Genie
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pb-6">
          {restaurants.map((r) => (
            <RestaurantCard
              key={r.id}
              restaurant={r}
              onSelect={(id) => onSelectRestaurant(id)}
              onSelectDish={(restId, dishId) => onSelectRestaurant(restId, dishId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
