import type { CartSnapshot } from "../services/cartService.js";
import type { PreviewOrderResponse } from "../services/orderService.js";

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

export interface PlacedOrderSummary {
  order_id: string;
  status: string;
  restaurant: { id: string; name: string };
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

export interface PersistedUserMessageContent {
  text: string;
}

export interface PersistedToolMessageContent {
  call_id: string;
  name: string;
  arguments: Record<string, unknown>;
  output: unknown;
  is_error: boolean;
  latency_ms: number;
  guardrail_blocked: boolean;
  blocked_code?: string;
  security_flags: string[];
}

export interface PersistedAssistantMessageContent {
  text: string;
  tool_traces: ToolTraceEntry[];
  guardrail_badges: GuardrailBadge[];
  preview?: PreviewOrderResponse | null;
  order_placed?: PlacedOrderSummary | null;
  usage: TokenUsage;
  model: string;
  thinking_level: string;
  latency_ms: number;
  session_context_summary?: string;
}

export interface ChatSessionSummary {
  id: string;
  title: string;
  message_count: number;
  last_message_preview: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessageView {
  id: string;
  session_id: string;
  role: "user" | "assistant" | "tool";
  content:
    | PersistedUserMessageContent
    | PersistedAssistantMessageContent
    | PersistedToolMessageContent;
  created_at: string;
}

export type GenieStreamEvent =
  | { event: "session"; data: { session_id: string; title: string; is_new: boolean } }
  | { event: "status"; data: { phase: string; message: string } }
  | {
      event: "tool_start";
      data: {
        call_id: string;
        name: string;
        arguments: Record<string, unknown>;
        started_at: string;
      };
    }
  | { event: "tool_result"; data: ToolTraceEntry }
  | { event: "guardrail"; data: GuardrailBadge }
  | { event: "cart_update"; data: CartSnapshot }
  | { event: "order_preview"; data: PreviewOrderResponse }
  | { event: "order_placed"; data: PlacedOrderSummary }
  | { event: "text_delta"; data: { delta: string } }
  | {
      event: "done";
      data: {
        session_id: string;
        message_id: string;
        text: string;
        tool_traces: ToolTraceEntry[];
        guardrail_badges: GuardrailBadge[];
        preview: PreviewOrderResponse | null;
        order_placed: PlacedOrderSummary | null;
        usage: TokenUsage;
        model: string;
        thinking_level: string;
        latency_ms: number;
      };
    }
  | { event: "error"; data: { code: string; message: string } };
