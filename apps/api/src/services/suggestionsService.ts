import { getTimeOfDayContext } from "@twiggy/shared";
import type { SqliteDb } from "../db/index.js";
import { parseJsonArray, type OrderRow, type SafeUser } from "../db/types.js";
import { searchRestaurants } from "./catalogService.js";

export function getSuggestions(db: SqliteDb, user: SafeUser, now: Date = new Date()) {
  const timeOfDay = getTimeOfDayContext(now);

  // G2: Order your usual (recent past orders)
  const pastOrders = db
    .prepare(`
      SELECT id, restaurant_id, items_snapshot, total, placed_at, status
      FROM orders
      WHERE user_id = ? AND status <> 'CANCELLED'
      ORDER BY placed_at DESC
      LIMIT 5
    `)
    .all(user.id) as Array<
    Pick<OrderRow, "id" | "restaurant_id" | "items_snapshot" | "total" | "placed_at" | "status">
  >;

  const usuals = pastOrders.map((o) => {
    const rest = db
      .prepare(`SELECT id, name, is_open FROM restaurants WHERE id = ?`)
      .get(o.restaurant_id) as { id: string; name: string; is_open: number } | undefined;
    const items = parseJsonArray<{ dish_id: string; name: string; quantity: number }>(
      o.items_snapshot,
    );
    return {
      order_id: o.id,
      restaurant_id: o.restaurant_id,
      restaurant_name: rest?.name ?? o.restaurant_id,
      is_open: rest?.is_open === 1,
      items: items.map((i) => ({ dish_id: i.dish_id, name: i.name, quantity: i.quantity })),
      total: o.total,
      placed_at: o.placed_at,
    };
  });

  // Bonus: time-of-day safe picks in user's city
  const picks = searchRestaurants(db, user, {
    city: user.city,
    include_closed: false,
    sort_by: "rating",
    limit: 6,
  }).restaurants.filter((r) =>
    timeOfDay.prefer_late_night
      ? r.open_hours === "18:00-02:00" || timeOfDay.preferred_cuisines.includes(r.cuisine)
      : timeOfDay.preferred_cuisines.includes(r.cuisine),
  );

  return {
    time_of_day: timeOfDay,
    usuals,
    recommended_restaurants: picks.slice(0, 4),
    hint_hinglish: `${timeOfDay.label_hinglish} Try: ${timeOfDay.suggested_queries.join(", ")}.`,
  };
}
