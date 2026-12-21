import { z } from "zod";
import {
  CITIES,
  DIETS,
  normalizeAllergens,
  normalizeCity,
  type City,
} from "./constants.js";

export const CitySchema = z
  .string()
  .trim()
  .min(1)
  .transform((val, ctx): City => {
    const normalized = normalizeCity(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Invalid city "${val}". Expected one of: ${CITIES.join(", ")}`,
      });
      return z.NEVER;
    }
    return normalized;
  });

export const DietSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.enum(DIETS));

export const AllergensSchema = z
  .array(z.string().trim().min(1))
  .default([])
  .transform((list) => normalizeAllergens(list));

export const SignupRequestSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6).max(128),
  name: z.string().trim().min(1).max(80).default("Guest"),
  address: z.string().trim().min(3).max(200),
  city: CitySchema,
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  diet: DietSchema.default("nonveg"),
  allergens: AllergensSchema.optional().transform((v) => v ?? []),
  budget: z.number().int().positive().max(100000).nullable().optional(),
});

export const LoginRequestSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1).max(128),
});

export const UpdateProfileRequestSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  address: z.string().trim().min(3).max(200).optional(),
  city: CitySchema.optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  diet: DietSchema.optional(),
  allergens: z
    .array(z.string().trim().min(1))
    .transform((list) => normalizeAllergens(list))
    .optional(),
  budget: z.number().int().positive().max(100000).nullable().optional(),
});

export const EvalTokenRequestSchema = z.object({
  diet: DietSchema,
  allergens: z
    .array(z.string().trim().min(1))
    .default([])
    .transform((list) => normalizeAllergens(list)),
  city: CitySchema,
  budget: z.number().int().positive().max(100000).nullable().optional(),
  address: z.string().trim().min(3).max(200).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  name: z.string().trim().min(1).max(80).optional(),
});

export const SortBySchema = z.enum([
  "relevance",
  "rating",
  "eta",
  "price_asc",
  "price_desc",
]);

export const SearchRestaurantsInputSchema = z.object({
  query: z.string().max(120).optional(),
  city: CitySchema.optional(),
  cuisine: z.string().max(40).optional(),
  max_price: z.number().int().positive().optional(),
  min_rating: z.number().min(0).max(5).optional(),
  max_eta_minutes: z.number().int().positive().optional(),
  spice_min: z.number().int().min(0).max(5).optional(),
  spice_max: z.number().int().min(0).max(5).optional(),
  diet: DietSchema.optional(),
  exclude_allergens: z.array(z.string().trim().min(1)).optional(),
  include_closed: z.boolean().default(true),
  sort_by: SortBySchema.default("relevance"),
  limit: z.number().int().min(1).max(30).default(10),
});

export const GetMenuInputSchema = z.object({
  restaurant_id: z.string().regex(/^R\d{3}$/, "restaurant_id must look like R001"),
  query: z.string().max(100).optional(),
  max_price: z.number().int().positive().optional(),
  spice_min: z.number().int().min(0).max(5).optional(),
  spice_max: z.number().int().min(0).max(5).optional(),
  safe_only: z.boolean().default(false),
});

export const AddToCartInputSchema = z.object({
  dish_id: z.string().regex(/^D\d{4}$/, "dish_id must look like D0001"),
  quantity: z.number().int().min(0).max(50).default(1),
  replace_cart: z.boolean().default(false),
  mode: z.enum(["increment", "set"]).default("increment"),
});

export const UpdateCartItemInputSchema = z.object({
  quantity: z.number().int().min(0).max(50),
});

export const PlaceOrderInputSchema = z.object({
  confirmation_id: z.string().min(8).max(128),
  confirm_high_value: z.boolean().default(false),
});

export const TrackOrderInputSchema = z.object({
  order_id: z.string().min(4).max(64),
});

export const CancelOrderInputSchema = z.object({
  order_id: z.string().min(4).max(64),
  reason: z.string().max(200).optional(),
});
