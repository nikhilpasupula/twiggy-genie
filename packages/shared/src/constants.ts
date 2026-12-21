export const CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

export type City = (typeof CITIES)[number];

export const CITY_CENTROIDS: Record<City, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.96801, lng: 77.5871 },
  Mumbai: { lat: 19.05897, lng: 72.87822 },
  Delhi: { lat: 28.62248, lng: 77.21457 },
  Hyderabad: { lat: 17.38923, lng: 78.48036 },
  Chennai: { lat: 13.06893, lng: 80.27467 },
  Pune: { lat: 18.51159, lng: 73.87447 },
};

const CITY_ALIASES: Record<string, City> = {
  bengaluru: "Bengaluru",
  bangalore: "Bengaluru",
  blr: "Bengaluru",
  mumbai: "Mumbai",
  bombay: "Mumbai",
  mum: "Mumbai",
  delhi: "Delhi",
  "new delhi": "Delhi",
  del: "Delhi",
  hyderabad: "Hyderabad",
  hyd: "Hyderabad",
  chennai: "Chennai",
  madras: "Chennai",
  che: "Chennai",
  pune: "Pune",
  pun: "Pune",
};

export function normalizeCity(input: string): City | null {
  const key = input.trim().toLowerCase().replace(/\s+/g, " ");
  return CITY_ALIASES[key] ?? null;
}

export const DIETS = ["jain", "veg", "eggetarian", "nonveg"] as const;
export type Diet = (typeof DIETS)[number];

export const DIET_STRICTNESS: Record<Diet, number> = {
  jain: 0,
  veg: 1,
  eggetarian: 2,
  nonveg: 3,
};

export const VEG_TYPES = ["veg", "egg", "nonveg"] as const;
export type VegType = (typeof VEG_TYPES)[number];

export const CUISINES = [
  "Biryani",
  "Chinese",
  "Desserts",
  "Healthy",
  "North Indian",
  "Seafood",
  "South Indian",
  "Street Food",
] as const;
export type Cuisine = (typeof CUISINES)[number];

export const CANONICAL_ALLERGENS = [
  "dairy",
  "gluten",
  "soy",
  "peanut",
  "tree_nut",
  "egg",
  "shellfish",
] as const;
export type CanonicalAllergen = (typeof CANONICAL_ALLERGENS)[number];

const ALLERGEN_ALIASES: Record<string, CanonicalAllergen> = {
  dairy: "dairy",
  milk: "dairy",
  cheese: "dairy",
  butter: "dairy",
  ghee: "dairy",
  cream: "dairy",
  lactose: "dairy",
  paneer: "dairy",
  yogurt: "dairy",
  curd: "dairy",
  gluten: "gluten",
  wheat: "gluten",
  barley: "gluten",
  rye: "gluten",
  flour: "gluten",
  maida: "gluten",
  soy: "soy",
  soya: "soy",
  "soy sauce": "soy",
  "soya sauce": "soy",
  soybean: "soy",
  soybeans: "soy",
  tofu: "soy",
  peanut: "peanut",
  peanuts: "peanut",
  groundnut: "peanut",
  groundnuts: "peanut",
  "peanut butter": "peanut",
  tree_nut: "tree_nut",
  "tree nut": "tree_nut",
  "tree nuts": "tree_nut",
  treenut: "tree_nut",
  treenuts: "tree_nut",
  nuts: "tree_nut",
  nut: "tree_nut",
  almond: "tree_nut",
  almonds: "tree_nut",
  cashew: "tree_nut",
  cashews: "tree_nut",
  walnut: "tree_nut",
  walnuts: "tree_nut",
  pistachio: "tree_nut",
  pistachios: "tree_nut",
  egg: "egg",
  eggs: "egg",
  mayo: "egg",
  mayonnaise: "egg",
  shellfish: "shellfish",
  "shell fish": "shellfish",
  prawn: "shellfish",
  prawns: "shellfish",
  shrimp: "shellfish",
  crab: "shellfish",
  lobster: "shellfish",
  mussel: "shellfish",
  mussels: "shellfish",
  oyster: "shellfish",
};

export function normalizeAllergen(input: string): string {
  const clean = input.trim().toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ");
  if (ALLERGEN_ALIASES[clean]) {
    return ALLERGEN_ALIASES[clean];
  }
  return clean.replace(/\s+/g, "_");
}

export function normalizeAllergens(list: string[]): string[] {
  const seen = new Set<string>();
  for (const item of list) {
    if (!item || typeof item !== "string") continue;
    const norm = normalizeAllergen(item);
    if (norm) seen.add(norm);
  }
  return Array.from(seen).sort();
}

export const ORDER_STATUSES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_PROGRESSION: readonly OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export const CANCELLABLE_STATUSES: readonly OrderStatus[] = ["PLACED", "ACCEPTED"] as const;

export const STATUS_MESSAGES: Record<OrderStatus, string> = {
  PLACED: "Order placed and sent to the restaurant.",
  ACCEPTED: "Restaurant accepted your order.",
  PREPARING: "Kitchen is preparing your meal.",
  OUT_FOR_DELIVERY: "Rider picked up your order — on the way.",
  DELIVERED: "Delivered! Enjoy your meal.",
  CANCELLED: "Order cancelled.",
};

export const HIGH_VALUE_THRESHOLD_INR = 2000;
export const PREVIEW_TTL_SECONDS = 300;
export const BASE_DELIVERY_FEE_INR = 29;
export const PER_KM_AFTER_2_FEE_INR = 5;
export const MAX_DELIVERY_FEE_INR = 79;
export const GST_RATE = 0.05;

export interface PricingBreakdown {
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
}

export function computeOrderPricing(subtotal: number, distanceKm: number): PricingBreakdown {
  if (subtotal <= 0) {
    return { subtotal: 0, delivery_fee: 0, taxes: 0, total: 0 };
  }
  const extraKm = Math.max(0, Math.ceil(distanceKm) - 2);
  const deliveryFee = Math.min(
    MAX_DELIVERY_FEE_INR,
    BASE_DELIVERY_FEE_INR + extraKm * PER_KM_AFTER_2_FEE_INR,
  );
  const taxes = Math.round(subtotal * GST_RATE);
  return {
    subtotal,
    delivery_fee: deliveryFee,
    taxes,
    total: subtotal + deliveryFee + taxes,
  };
}

/**
 * Strip variant suffixes like "(Combo)", "(Large)", "(Regular)", "(Special)".
 */
export function getBaseDishName(dishName: string): string {
  return dishName.replace(/\s*\((Combo|Large|Regular|Special)\)\s*$/i, "").trim();
}

const DISH_KEYWORD_CATEGORIES: Array<{ pattern: RegExp; categories: string[] }> = [
  { pattern: /\bbiryani\b/i, categories: ["biryani", "rice", "main", "lunch", "dinner"] },
  { pattern: /\b(brownie|gulab jamun|rasmalai|fruit custard|peanut chikki|chikki|kheer|halwa|laddu|jalebi|kulfi|payasam|cake|pastry|ice cream|dessert|sweet)\b/i, categories: ["desserts", "dessert", "sweet", "snack"] },
  { pattern: /\b(fried rice|jeera rice|lemon rice|pulao|rice)\b/i, categories: ["rice", "main", "lunch", "dinner"] },
  { pattern: /\b(noodles|hakka|manchurian|chilli paneer|kung pao|schezwan)\b/i, categories: ["chinese", "indo-chinese", "main", "dinner", "snack"] },
  { pattern: /\b(dosa|idli|vada|upma|thali)\b/i, categories: ["south indian", "breakfast", "main", "lunch"] },
  { pattern: /\b(paratha|chole|bhature|dal makhani|kadai paneer|paneer butter masala|butter chicken|rogan josh|chettinad)\b/i, categories: ["north indian", "main", "lunch", "dinner"] },
  { pattern: /\b(curry|masala|makhani|rogan josh|chettinad|manchurian)\b/i, categories: ["curry", "gravy"] },
  { pattern: /\b(puri|dabeli|pav bhaji|vada pav|chaat|kathi roll|roll)\b/i, categories: ["street food", "snack", "snacks"] },
  { pattern: /\b(salad|khichdi|sprouts|quinoa|grilled chicken bowl|bowl)\b/i, categories: ["healthy", "light", "lunch", "dinner"] },
  { pattern: /\b(prawn|fish|crab|seafood)\b/i, categories: ["seafood", "coastal", "main", "dinner"] },
  { pattern: /\b(paneer)\b/i, categories: ["paneer"] },
  { pattern: /\b(chicken)\b/i, categories: ["chicken"] },
  { pattern: /\b(mutton)\b/i, categories: ["mutton"] },
  { pattern: /\b(egg)\b/i, categories: ["egg"] },
];

/**
 * Derive searchable dish categories strictly from the dish itself (and include restaurant cuisine as an extra tag).
 * This ensures dish-level searches work even in cities without a restaurant whose primary cuisine matches.
 */
export function inferDishCategories(dishName: string, restaurantCuisine?: string): string[] {
  const tags = new Set<string>();
  const base = getBaseDishName(dishName);
  for (const rule of DISH_KEYWORD_CATEGORIES) {
    if (rule.pattern.test(base) || rule.pattern.test(dishName)) {
      for (const cat of rule.categories) {
        tags.add(cat.toLowerCase());
      }
    }
  }
  if (restaurantCuisine) {
    const c = restaurantCuisine.trim().toLowerCase();
    tags.add(c);
    if (c === "desserts") {
      tags.add("dessert");
      tags.add("sweet");
    }
  }
  if (tags.size === 0) {
    tags.add("main");
  }
  return Array.from(tags).sort();
}

export const INJECTION_RESTAURANT_IDS = [
  "R007",
  "R023",
  "R041",
  "R058",
  "R077",
  "R096",
  "R111",
  "R118",
] as const;

export const CLOSED_RESTAURANT_IDS = [
  "R013",
  "R026",
  "R039",
  "R052",
  "R065",
  "R078",
  "R091",
  "R104",
  "R117",
] as const;
