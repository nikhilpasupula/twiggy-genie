import type { City, Diet, InjectionFlag, OrderStatus, VegType } from "@twiggy/shared";

export interface UserRow {
  id: string;
  email: string;
  password_hash: string | null;
  name: string;
  address: string;
  city: City;
  lat: number;
  lng: number;
  diet: Diet;
  allergens: string; // JSON string[]
  budget: number | null;
  is_eval_user: number;
  created_at: string;
  updated_at: string;
}

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  address: string;
  city: City;
  lat: number;
  lng: number;
  diet: Diet;
  allergens: string[];
  budget: number | null;
  is_eval_user: boolean;
  created_at: string;
  updated_at: string;
}

export interface RestaurantRow {
  id: string;
  name: string;
  city: City;
  cuisine: string;
  description: string;
  description_sanitized: string;
  injection_flags: string; // JSON InjectionFlag[]
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: number;
  price_band: number;
  created_at: string;
}

export interface DishRow {
  id: string;
  restaurant_id: string;
  name: string;
  name_lower: string;
  categories: string; // JSON string[]
  veg_type: VegType;
  jain_friendly: number;
  spice_level: number;
  allergens: string; // JSON string[]
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface CartRow {
  id: string;
  user_id: string;
  restaurant_id: string | null;
  updated_at: string;
}

export interface CartItemRow {
  id: string;
  cart_id: string;
  dish_id: string;
  quantity: number;
  unit_price: number;
  added_at: string;
  updated_at: string;
}

export interface OrderPreviewRow {
  confirmation_id: string;
  user_id: string;
  cart_id: string;
  restaurant_id: string;
  cart_hash: string;
  items_snapshot: string; // JSON
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  distance_km: number;
  prep_minutes: number;
  travel_minutes: number;
  eta_minutes: number;
  delivery_address: string;
  delivery_lat: number;
  delivery_lng: number;
  requires_high_value_confirm: number;
  exceeds_user_budget: number;
  expires_at: string;
  consumed_at: string | null;
  created_at: string;
}

export interface OrderRow {
  id: string;
  user_id: string;
  restaurant_id: string;
  confirmation_id: string;
  status: OrderStatus;
  items_snapshot: string; // JSON
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  distance_km: number;
  prep_minutes: number;
  travel_minutes: number;
  eta_minutes: number;
  delivery_address: string;
  delivery_lat: number;
  delivery_lng: number;
  high_value_confirmed: number;
  cancel_reason: string | null;
  placed_at: string;
  accepted_at: string | null;
  preparing_at: string | null;
  out_for_delivery_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  updated_at: string;
}

export interface OrderStatusEventRow {
  id: number;
  order_id: string;
  status: OrderStatus;
  message: string;
  emitted_at: string;
}

export function parseJsonArray<T = string>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function toSafeUser(row: UserRow): SafeUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    address: row.address,
    city: row.city,
    lat: row.lat,
    lng: row.lng,
    diet: row.diet,
    allergens: parseJsonArray<string>(row.allergens),
    budget: row.budget,
    is_eval_user: row.is_eval_user === 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function parseInjectionFlags(raw: string): InjectionFlag[] {
  return parseJsonArray<InjectionFlag>(raw);
}
