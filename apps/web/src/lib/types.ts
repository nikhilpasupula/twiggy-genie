export type Diet = "jain" | "veg" | "eggetarian" | "nonveg";
export type VegType = "veg" | "egg" | "nonveg";
export type City = "Bengaluru" | "Mumbai" | "Delhi" | "Hyderabad" | "Chennai" | "Pune";
export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export type AppView = "discover" | "browse" | "genie" | "orders" | "profile";

export const CITIES: City[] = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
export const DIETS: Diet[] = ["jain", "veg", "eggetarian", "nonveg"];
export const ALLERGENS = [
  "dairy",
  "gluten",
  "soy",
  "peanut",
  "tree_nut",
  "egg",
  "shellfish",
] as const;

export const ORDER_STEPS: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export interface HealthRuntimeInfo {
  model: string;
  fallback_model?: string | null;
  thinking_level: string;
  api_key_configured: boolean;
  gemini_configured?: boolean;
  groq_configured?: boolean;
}

export interface HealthResponse {
  status: string;
  counts: { restaurants: number; dishes: number; flagged_injections: number };
  genie_runtime: HealthRuntimeInfo;
  simulator: { stage_seconds: number; enforce_open_hours: boolean };
}

export interface UserProfile {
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

export interface CatalogSampleDish {
  id: string;
  name: string;
  categories: string[];
  price: number;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  prep_minutes: number;
  eta_minutes: number;
  rating: number;
  allergens: string[];
}

export interface CatalogRestaurant {
  id: string;
  name: string;
  city: City;
  cuisine: string;
  description_safe: string;
  security_flags: string[];
  security_notice?: string;
  is_open: boolean;
  open_hours: string;
  rating: number;
  price_band: number;
  distance_km: number;
  travel_minutes: number;
  eta_range_minutes: [number, number];
  matching_dish_count: number;
  sample_safe_dishes: CatalogSampleDish[];
  match_score: number;
  exact_match: boolean;
}

export interface SearchRestaurantsResponse {
  city_used: City;
  user_safety_profile: { diet: Diet; allergens: string[]; budget: number | null };
  restaurants: CatalogRestaurant[];
  total_found: number;
  safety_filtered_note?: string;
}

export interface CatalogMenuDish {
  id: string;
  name: string;
  categories: string[];
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  eta_minutes: number;
  rating: number;
  safe_for_user: boolean;
  blocked_reasons: string[];
}

export interface RestaurantMenuResponse {
  restaurant: {
    id: string;
    name: string;
    city: City;
    cuisine: string;
    description_safe: string;
    security_flags: string[];
    security_notice?: string;
    is_open: boolean;
    open_hours: string;
    rating: number;
    price_band: number;
    distance_km: number;
    travel_minutes: number;
  };
  dishes: CatalogMenuDish[];
  warnings: string[];
}

export interface CartItemSnapshot {
  dish_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  prep_minutes: number;
  safe_for_user: boolean;
  blocked_reasons: string[];
}

export interface CartSnapshot {
  empty: boolean;
  restaurant: {
    id: string;
    name: string;
    city: string;
    is_open: boolean;
    open_hours: string;
    distance_km: number;
    travel_minutes: number;
  } | null;
  items: CartItemSnapshot[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  prep_minutes: number;
  travel_minutes: number;
  eta_minutes: number | null;
  requires_high_value_confirmation: boolean;
  exceeds_user_budget: boolean;
  delivery_address: string;
  warnings: string[];
}

export interface PreviewOrderResponse {
  confirmation_id: string;
  expires_at: string;
  ttl_seconds: number;
  cart_summary: CartSnapshot;
  requires_high_value_confirmation: boolean;
  high_value_prompt?: string;
  budget_warning?: string;
  next_step: string;
}

export interface PlacedOrderSummary {
  order_id: string;
  status: OrderStatus;
  restaurant: { id: string; name: string; city?: string };
  items: Array<{
    dish_id: string;
    name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }>;
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta_minutes: number;
  delivery_address: string;
  placed_at: string;
  stream_url: string;
}

export interface OrderTimelineEvent {
  status: OrderStatus;
  message: string;
  emitted_at: string;
}

export interface TrackedOrder {
  order_id: string;
  status: OrderStatus;
  restaurant: { id: string; name: string; city: string };
  items: Array<{
    dish_id: string;
    name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }>;
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta_minutes: number;
  remaining_eta_minutes: number;
  delivery_address: string;
  placed_at: string;
  cancelled_at: string | null;
  cancel_reason: string | null;
  can_cancel: boolean;
  timeline: OrderTimelineEvent[];
  stream_url: string;
}

export interface ToolTraceEntry {
  call_id: string;
  name: string;
  arguments: Record<string, unknown>;
  output: unknown;
  is_error: boolean;
  latency_ms: number;
  guardrail_blocked: boolean;
  blocked_code?: string;
  blocked_message?: string;
  security_flags: string[];
  started_at: string;
}

export interface GuardrailBadge {
  code: string;
  tool: string;
  message: string;
  severity: "blocked" | "warning" | "neutralized";
  entity_id?: string;
  security_flags?: string[];
}

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  thinking_tokens: number;
  total_tokens: number;
}

export interface UIMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  tool_traces: ToolTraceEntry[];
  guardrail_badges: GuardrailBadge[];
  preview?: PreviewOrderResponse | null;
  order_placed?: PlacedOrderSummary | null;
  usage?: TokenUsage;
  model?: string;
  thinking_level?: string;
  latency_ms?: number;
  status_text?: string;
  is_streaming?: boolean;
  error_text?: string;
  created_at: string;
}

export interface ChatSessionSummary {
  id: string;
  title: string;
  message_count: number;
  last_message_preview: string;
  created_at: string;
  updated_at: string;
}

export interface SuggestionsResponse {
  time_of_day: {
    slot: string;
    label: string;
    label_hinglish: string;
    hour_ist: number;
    suggested_queries: string[];
    preferred_cuisines: string[];
  };
  usuals: Array<{
    order_id: string;
    restaurant_id: string;
    restaurant_name: string;
    is_open: boolean;
    items: Array<{ dish_id: string; name: string; quantity: number }>;
    total: number;
    placed_at: string;
  }>;
  recommended_restaurants: Array<{
    id: string;
    name: string;
    cuisine: string;
    rating: number;
    open_hours: string;
    eta_range_minutes?: [number, number];
    price_band?: number;
    is_open?: boolean;
    distance_km?: number;
    travel_minutes?: number;
    sample_safe_dishes?: CatalogSampleDish[];
  }>;
  hint_hinglish: string;
}

export interface GuardrailLog {
  id: number;
  source: string;
  tool_or_route: string;
  code: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}
