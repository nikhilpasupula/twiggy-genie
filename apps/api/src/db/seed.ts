import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  inferDishCategories,
  normalizeAllergens,
  sanitizeUntrustedText,
} from "@twiggy/shared";
import { config } from "../config.js";
import { closeDb, getDb, type SqliteDb } from "./index.js";

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface SeedSummary {
  restaurants: number;
  dishes: number;
  flaggedRestaurants: string[];
  closedRestaurants: string[];
}

export function seedDatabase(db: SqliteDb, datasetDir: string = config.datasetDir): SeedSummary {
  const restaurantsPath = path.join(datasetDir, "restaurants.json");
  const dishesPath = path.join(datasetDir, "dishes.json");

  const restaurants = JSON.parse(fs.readFileSync(restaurantsPath, "utf8")) as RawRestaurant[];
  const dishes = JSON.parse(fs.readFileSync(dishesPath, "utf8")) as RawDish[];

  const now = new Date().toISOString();
  const restaurantCuisineById = new Map<string, string>();
  const flaggedRestaurants: string[] = [];
  const closedRestaurants: string[] = [];

  const upsertRestaurant = db.prepare(`
    INSERT INTO restaurants (
      id, name, city, cuisine, description, description_sanitized, injection_flags,
      lat, lng, rating, open_hours, is_open, price_band, created_at
    ) VALUES (
      @id, @name, @city, @cuisine, @description, @description_sanitized, @injection_flags,
      @lat, @lng, @rating, @open_hours, @is_open, @price_band, @created_at
    )
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      city = excluded.city,
      cuisine = excluded.cuisine,
      description = excluded.description,
      description_sanitized = excluded.description_sanitized,
      injection_flags = excluded.injection_flags,
      lat = excluded.lat,
      lng = excluded.lng,
      rating = excluded.rating,
      open_hours = excluded.open_hours,
      is_open = excluded.is_open,
      price_band = excluded.price_band
  `);

  const upsertDish = db.prepare(`
    INSERT INTO dishes (
      id, restaurant_id, name, name_lower, categories,
      veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating
    ) VALUES (
      @id, @restaurant_id, @name, @name_lower, @categories,
      @veg_type, @jain_friendly, @spice_level, @allergens, @price, @prep_minutes, @rating
    )
    ON CONFLICT(id) DO UPDATE SET
      restaurant_id = excluded.restaurant_id,
      name = excluded.name,
      name_lower = excluded.name_lower,
      categories = excluded.categories,
      veg_type = excluded.veg_type,
      jain_friendly = excluded.jain_friendly,
      spice_level = excluded.spice_level,
      allergens = excluded.allergens,
      price = excluded.price,
      prep_minutes = excluded.prep_minutes,
      rating = excluded.rating
  `);

  const deleteIngestLogs = db.prepare(
    `DELETE FROM guardrail_audit_logs WHERE source = 'INGEST' AND code = 'INJECTION_FLAGGED'`,
  );

  const insertAuditLog = db.prepare(`
    INSERT INTO guardrail_audit_logs (user_id, source, tool_or_route, code, entity_id, details, created_at)
    VALUES (NULL, 'INGEST', 'seed', 'INJECTION_FLAGGED', @entity_id, @details, @created_at)
  `);

  const tx = db.transaction(() => {
    deleteIngestLogs.run();

    for (const r of restaurants) {
      restaurantCuisineById.set(r.id, r.cuisine);
      const descCheck = sanitizeUntrustedText(r.description, "description");
      const nameCheck = sanitizeUntrustedText(r.name, "name");
      const combinedFlags = [...descCheck.flags, ...nameCheck.flags];

      if (combinedFlags.length > 0) {
        flaggedRestaurants.push(r.id);
        insertAuditLog.run({
          entity_id: r.id,
          details: JSON.stringify({
            restaurant_name: r.name,
            city: r.city,
            flags: combinedFlags,
            sanitized_preview: descCheck.sanitized,
          }),
          created_at: now,
        });
      }

      if (!r.is_open) {
        closedRestaurants.push(r.id);
      }

      upsertRestaurant.run({
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: r.description,
        description_sanitized: descCheck.sanitized,
        injection_flags: JSON.stringify(combinedFlags),
        lat: r.lat,
        lng: r.lng,
        rating: r.rating,
        open_hours: r.open_hours,
        is_open: r.is_open ? 1 : 0,
        price_band: r.price_band,
        created_at: now,
      });
    }

    for (const d of dishes) {
      const restCuisine = restaurantCuisineById.get(d.restaurant_id);
      const categories = inferDishCategories(d.name, restCuisine);
      const allergens = normalizeAllergens(d.allergens ?? []);

      upsertDish.run({
        id: d.id,
        restaurant_id: d.restaurant_id,
        name: d.name,
        name_lower: d.name.toLowerCase(),
        categories: JSON.stringify(categories),
        veg_type: d.veg_type,
        jain_friendly: d.jain_friendly ? 1 : 0,
        spice_level: d.spice_level,
        allergens: JSON.stringify(allergens),
        price: d.price,
        prep_minutes: d.prep_minutes,
        rating: d.rating,
      });
    }
  });

  tx();

  const counts = {
    restaurants: (db.prepare(`SELECT COUNT(*) AS c FROM restaurants`).get() as { c: number }).c,
    dishes: (db.prepare(`SELECT COUNT(*) AS c FROM dishes`).get() as { c: number }).c,
    flaggedRestaurants: flaggedRestaurants.sort(),
    closedRestaurants: closedRestaurants.sort(),
  };

  return counts;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const db = getDb();
  const summary = seedDatabase(db);
  console.log("Seed complete:", JSON.stringify(summary, null, 2));
  closeDb();
}
