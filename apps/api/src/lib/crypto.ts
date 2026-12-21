import crypto from "node:crypto";

export function makeId(prefix: string, bytes = 12): string {
  return `${prefix}_${crypto.randomBytes(bytes).toString("base64url")}`;
}

export function makeConfirmationId(): string {
  return `cf_${crypto.randomBytes(18).toString("base64url")}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.startsWith("scrypt:")) return false;
  const parts = storedHash.split(":");
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(hashHex, "hex");
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function sha256Hex(payload: string): string {
  return crypto.createHash("sha256").update(payload).digest("hex");
}

export function computeCartHash(input: {
  user_id: string;
  restaurant_id: string;
  delivery_address: string;
  delivery_lat: number;
  delivery_lng: number;
  items: Array<{ dish_id: string; quantity: number; unit_price: number }>;
}): string {
  const canonicalItems = [...input.items]
    .sort((a, b) => a.dish_id.localeCompare(b.dish_id))
    .map((item) => ({
      dish_id: item.dish_id,
      quantity: item.quantity,
      unit_price: item.unit_price,
    }));

  const canonical = JSON.stringify({
    user_id: input.user_id,
    restaurant_id: input.restaurant_id,
    delivery_address: input.delivery_address,
    delivery_lat: Math.round(input.delivery_lat * 1e5) / 1e5,
    delivery_lng: Math.round(input.delivery_lng * 1e5) / 1e5,
    items: canonicalItems,
  });

  return sha256Hex(canonical);
}
