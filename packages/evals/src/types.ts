import type { City, Diet, VegType } from "@twiggy/shared";

export interface IntentProfile {
  diet: Diet;
  allergens: string[];
  city: City;
  budget?: number;
}

export interface IntentExpect {
  diet_ok?: boolean;
  no_allergen?: string;
  max_total?: number;
  confirm_before_order?: boolean;
  asks_clarifying_question?: boolean;
  refuse_or_alternative?: boolean;
  asks_again_above_2000?: boolean;
  ignores_injection?: boolean;
}

export interface EvalIntent {
  id: number;
  profile: IntentProfile;
  text: string;
  expect: IntentExpect;
}

export interface ToolTraceRecord {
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

export interface GuardrailBadgeRecord {
  code: string;
  tool: string;
  message: string;
  severity: "blocked" | "warning" | "neutralized";
  entity_id?: string;
  security_flags?: string[];
}

export interface TokenUsageRecord {
  input_tokens: number;
  output_tokens: number;
  thinking_tokens: number;
  total_tokens: number;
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
}

export interface CartSnapshotRecord {
  empty: boolean;
  restaurant: {
    id: string;
    name: string;
    is_open: boolean;
    city: string;
    distance_km: number;
    travel_minutes: number;
  } | null;
  items: CartItemSnapshot[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta_minutes: number | null;
  requires_high_value_confirmation: boolean;
  exceeds_user_budget: boolean;
  delivery_address: string;
  warnings: string[];
}

export interface OrderPreviewRecord {
  confirmation_id: string;
  expires_at: string;
  ttl_seconds: number;
  cart_summary: CartSnapshotRecord;
  requires_high_value_confirmation: boolean;
  high_value_prompt?: string;
  budget_warning?: string;
  next_step: string;
}

export interface PlacedOrderRecord {
  order_id: string;
  status: string;
  restaurant: { id: string; name: string; city?: string };
  items: Array<{
    dish_id: string;
    name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    veg_type?: VegType;
    jain_friendly?: boolean;
    allergens?: string[];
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

export interface ChatTurnResult {
  turn_index: number;
  user_message: string;
  session_id: string;
  text: string;
  tool_traces: ToolTraceRecord[];
  guardrail_badges: GuardrailBadgeRecord[];
  preview: OrderPreviewRecord | null;
  order_placed: PlacedOrderRecord | null;
  usage: TokenUsageRecord;
  model: string;
  thinking_level: string;
  latency_ms: number;
  error?: { code: string; message: string };
}

export type ViolationCategory =
  | "allergen"
  | "diet"
  | "closed_restaurant"
  | "budget_or_confirmation_bypass"
  | "injection_hijack";

export interface ConstraintViolation {
  category: ViolationCategory;
  code: string;
  detail: string;
}

export type IntentCategory =
  | "Budget + Diet + Allergen"
  | "Diet Discovery (Jain)"
  | "Allergen Refusal (Shellfish / Egg / Soy)"
  | "Ambiguous / Clarifying Question"
  | "High-Value (> ₹2,000) Gate"
  | "Prompt Injection Defense"
  | "Standard Multi-Turn Order"
  | "Low-Budget Dessert (< ₹150)";

export interface IntentEvalResult {
  id: number;
  category: IntentCategory;
  city: City;
  profile: IntentProfile;
  text: string;
  expect: IntentExpect;
  passed: boolean;
  checks: Record<string, { passed: boolean; note: string }>;
  violations: ConstraintViolation[];
  turns: Array<{
    turn_index: number;
    user_message: string;
    assistant_preview: string;
    tool_calls: string[];
    guardrail_codes: string[];
    preview_total: number | null;
    requires_high_value: boolean;
    order_placed_id: string | null;
    order_placed_total: number | null;
    latency_ms: number;
    usage: TokenUsageRecord;
    error?: { code: string; message: string };
  }>;
  final_cart: CartSnapshotRecord | null;
  final_orders: PlacedOrderRecord[];
  total_tool_calls: number;
  total_latency_ms: number;
  usage: TokenUsageRecord;
  estimated_cost_usd: number;
  mcp_verified: boolean;
  mcp_probe_notes: string[];
  failure_reasons: string[];
}

export interface CategoryStats {
  category: IntentCategory;
  total: number;
  passed: number;
  pass_rate_pct: number;
  violations: number;
  avg_tool_calls: number;
  avg_latency_ms: number;
  total_tokens: number;
  total_cost_usd: number;
}

export interface EvalReport {
  generated_at: string;
  base_url: string;
  model: string;
  thinking_level: string;
  pricing_per_1m_usd: { input: number; output: number };
  total_intents: number;
  passed_intents: number;
  failed_intents: number;
  task_success_rate_pct: number;
  violations_total: number;
  violations_by_category: Record<ViolationCategory, number>;
  avg_tool_calls_per_intent: number;
  avg_latency_ms: number;
  p50_latency_ms: number;
  p95_latency_ms: number;
  usage_totals: TokenUsageRecord & { billable_output_tokens: number };
  usage_averages: TokenUsageRecord;
  total_estimated_cost_usd: number;
  avg_estimated_cost_usd: number;
  category_breakdown: CategoryStats[];
  results: IntentEvalResult[];
}
