"use client";

import { Clock, MapPin, ShieldCheck, Star } from "lucide-react";
import type { CatalogRestaurant } from "@/lib/types";
import { FoodVisual } from "./FoodVisual";
import { VegIndicator } from "./VegBadge";

function priceBandLabel(band: number): string {
  const clamped = Math.max(1, Math.min(4, Math.round(band || 2)));
  return "₹".repeat(clamped);
}

export function RestaurantCard({
  restaurant,
  onSelect,
  onSelectDish,
}: {
  restaurant: CatalogRestaurant;
  onSelect: (restaurantId: string) => void;
  onSelectDish?: (restaurantId: string, dishId: string) => void;
}) {
  const etaText =
    restaurant.eta_range_minutes && restaurant.eta_range_minutes.length === 2
      ? restaurant.eta_range_minutes[0] === restaurant.eta_range_minutes[1]
        ? `${restaurant.eta_range_minutes[0]} min`
        : `${restaurant.eta_range_minutes[0]}–${restaurant.eta_range_minutes[1]} min`
      : `${restaurant.travel_minutes + 15} min`;

  const previewDishes = restaurant.sample_safe_dishes?.slice(0, 2) ?? [];

  return (
    <div className="group w-full text-left bg-white rounded-2xl border border-orange-100/90 overflow-hidden shadow-soft hover:shadow-card-hover hover:-translate-y-0.5 transition-all duration-200 flex flex-col">
      {/* Visual Header */}
      <button
        type="button"
        onClick={() => onSelect(restaurant.id)}
        className="relative overflow-hidden text-left block w-full"
      >
        <FoodVisual
          cuisine={restaurant.cuisine}
          name={restaurant.name}
          className={`h-36 w-full transition-transform duration-300 group-hover:scale-105 ${
            !restaurant.is_open ? "grayscale opacity-75" : ""
          }`}
        />

        {/* Subtle bottom scrim for crisp badge contrast */}
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/25 to-transparent pointer-events-none" />

        {/* Top-left status badge */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          {restaurant.is_open ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/95 backdrop-blur-sm text-fresh-700 text-[10px] font-extrabold shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-fresh-600" />
              OPEN
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-900/85 text-white text-[10px] font-extrabold shadow-sm">
              CLOSED
            </span>
          )}
          {restaurant.security_flags.length > 0 && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-600/95 text-white text-[9.5px] font-extrabold shadow-sm"
              title="Untrusted catalog directive neutralized by M5 sanitizer"
            >
              <ShieldCheck className="w-3 h-3" />
              Sanitized
            </span>
          )}
        </div>

        {/* Bottom-right ETA pill */}
        <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-sm text-charcoal text-[10.5px] font-extrabold shadow-sm">
          <Clock className="w-3 h-3 text-saffron-500" />
          {etaText}
        </span>

        {/* Bottom-left ID pill */}
        <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-charcoal/70 text-white font-mono text-[9.5px] font-semibold backdrop-blur-sm">
          {restaurant.id}
        </span>
      </button>

      {/* Body */}
      <div className="p-3.5 flex-1 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => onSelect(restaurant.id)}
          className="flex items-start justify-between gap-2 text-left w-full"
        >
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-charcoal truncate group-hover:text-saffron-600 transition-colors">
              {restaurant.name}
            </h3>
            <p className="text-[11.5px] font-medium text-stone-500 truncate">
              {restaurant.cuisine}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-fresh-600 text-white text-[11px] font-extrabold shrink-0 shadow-sm">
            <Star className="w-3 h-3 fill-white" />
            {restaurant.rating.toFixed(1)}
          </span>
        </button>

        {/* Compact safe dish preview chips */}
        {previewDishes.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {previewDishes.map((dish) => (
              <button
                key={dish.id}
                type="button"
                onClick={() =>
                  onSelectDish ? onSelectDish(restaurant.id, dish.id) : onSelect(restaurant.id)
                }
                className="inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-lg bg-cream hover:bg-saffron-50 border border-orange-100 hover:border-saffron-200 text-[10px] font-semibold text-stone-700 transition-colors"
                title={`View ${dish.name} (₹${dish.price})`}
              >
                <VegIndicator vegType={dish.veg_type} jainFriendly={false} size="xs" />
                <span className="truncate max-w-[115px]">{dish.name}</span>
                <span className="font-extrabold text-saffron-700 shrink-0">₹{dish.price}</span>
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => onSelect(restaurant.id)}
          className="flex items-center justify-between text-[11px] text-stone-500 pt-1.5 border-t border-stone-100 mt-auto w-full"
        >
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3 h-3 text-saffron-500" />
            {restaurant.distance_km} km
          </span>
          <span className="font-bold text-stone-700">{priceBandLabel(restaurant.price_band)}</span>
          <span className="font-semibold text-fresh-700">
            {restaurant.matching_dish_count} safe dish{restaurant.matching_dish_count === 1 ? "" : "es"}
          </span>
        </button>
      </div>
    </div>
  );
}
