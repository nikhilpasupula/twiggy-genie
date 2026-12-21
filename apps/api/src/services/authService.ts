import {
  CITY_CENTROIDS,
  type City,
  type Diet,
  normalizeAllergens,
} from "@twiggy/shared";
import type { SqliteDb } from "../db/index.js";
import { toSafeUser, type SafeUser, type UserRow } from "../db/types.js";
import { hashPassword, makeId, verifyPassword } from "../lib/crypto.js";
import { AppError } from "../lib/errors.js";
import { signToken } from "../lib/jwt.js";

function ensureCartExists(db: SqliteDb, userId: string): void {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO carts (id, user_id, restaurant_id, updated_at)
    VALUES (?, ?, NULL, ?)
    ON CONFLICT(user_id) DO NOTHING
  `).run(makeId("cart", 10), userId, now);
}

export function getUserById(db: SqliteDb, userId: string): SafeUser | null {
  const row = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as UserRow | undefined;
  return row ? toSafeUser(row) : null;
}

export function requireUserById(db: SqliteDb, userId: string): SafeUser {
  const user = getUserById(db, userId);
  if (!user) {
    throw new AppError(401, "UNAUTHORIZED", "User account no longer exists.");
  }
  return user;
}

export function signupUser(
  db: SqliteDb,
  input: {
    email: string;
    password: string;
    name: string;
    address: string;
    city: City;
    lat?: number;
    lng?: number;
    diet: Diet;
    allergens: string[];
    budget?: number | null;
  },
): { token: string; user: SafeUser } {
  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(input.email);
  if (existing) {
    throw new AppError(409, "EMAIL_EXISTS", "An account with this email already exists.");
  }

  const id = makeId("usr", 12);
  const now = new Date().toISOString();
  const centroid = CITY_CENTROIDS[input.city];
  const allergens = normalizeAllergens(input.allergens);

  db.transaction(() => {
    db.prepare(`
      INSERT INTO users (
        id, email, password_hash, name, address, city, lat, lng,
        diet, allergens, budget, is_eval_user, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      id,
      input.email,
      hashPassword(input.password),
      input.name,
      input.address,
      input.city,
      input.lat ?? centroid.lat,
      input.lng ?? centroid.lng,
      input.diet,
      JSON.stringify(allergens),
      input.budget ?? null,
      now,
      now,
    );
    ensureCartExists(db, id);
  })();

  const user = requireUserById(db, id);
  const token = signToken(user.id, false);
  return { token, user };
}

export function loginUser(
  db: SqliteDb,
  input: { email: string; password: string },
): { token: string; user: SafeUser } {
  const row = db.prepare(`SELECT * FROM users WHERE email = ?`).get(input.email) as
    | UserRow
    | undefined;
  if (!row || !verifyPassword(input.password, row.password_hash)) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }
  ensureCartExists(db, row.id);
  const user = toSafeUser(row);
  return { token: signToken(user.id, user.is_eval_user), user };
}

export function createEvalUserAndToken(
  db: SqliteDb,
  input: {
    diet: Diet;
    allergens: string[];
    city: City;
    budget?: number | null;
    address?: string;
    lat?: number;
    lng?: number;
    name?: string;
  },
): { token: string; user: SafeUser } {
  const id = makeId("usr_eval", 10);
  const email = `eval_${id}@eval.twiggy.local`;
  const now = new Date().toISOString();
  const centroid = CITY_CENTROIDS[input.city];
  const allergens = normalizeAllergens(input.allergens);
  const address = input.address ?? `${input.city} Central, ${input.city}`;

  db.transaction(() => {
    db.prepare(`
      INSERT INTO users (
        id, email, password_hash, name, address, city, lat, lng,
        diet, allergens, budget, is_eval_user, created_at, updated_at
      ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      id,
      email,
      input.name ?? "Eval User",
      address,
      input.city,
      input.lat ?? centroid.lat,
      input.lng ?? centroid.lng,
      input.diet,
      JSON.stringify(allergens),
      input.budget ?? null,
      now,
      now,
    );
    ensureCartExists(db, id);
  })();

  const user = requireUserById(db, id);
  const token = signToken(user.id, true);
  return { token, user };
}

export function updateUserProfile(
  db: SqliteDb,
  userId: string,
  patch: {
    name?: string;
    address?: string;
    city?: City;
    lat?: number;
    lng?: number;
    diet?: Diet;
    allergens?: string[];
    budget?: number | null;
  },
): SafeUser {
  const current = requireUserById(db, userId);
  const nextCity = patch.city ?? current.city;
  const centroid = CITY_CENTROIDS[nextCity];
  const cityChanged = patch.city !== undefined && patch.city !== current.city;

  const nextLat = patch.lat ?? (cityChanged ? centroid.lat : current.lat);
  const nextLng = patch.lng ?? (cityChanged ? centroid.lng : current.lng);
  const nextName = patch.name ?? current.name;
  const nextAddress = patch.address ?? current.address;
  const nextDiet = patch.diet ?? current.diet;
  const nextAllergens =
    patch.allergens !== undefined ? normalizeAllergens(patch.allergens) : current.allergens;
  const nextBudget = patch.budget !== undefined ? patch.budget : current.budget;
  const now = new Date().toISOString();

  db.transaction(() => {
    db.prepare(`
      UPDATE users
      SET name = ?, address = ?, city = ?, lat = ?, lng = ?,
          diet = ?, allergens = ?, budget = ?, updated_at = ?
      WHERE id = ?
    `).run(
      nextName,
      nextAddress,
      nextCity,
      nextLat,
      nextLng,
      nextDiet,
      JSON.stringify(nextAllergens),
      nextBudget,
      now,
      userId,
    );

    // Invalidate any unconsumed previews because address/safety profile/location may have changed
    db.prepare(`
      UPDATE order_previews
      SET expires_at = ?
      WHERE user_id = ? AND consumed_at IS NULL
    `).run(new Date(Date.now() - 1000).toISOString(), userId);
  })();

  return requireUserById(db, userId);
}
