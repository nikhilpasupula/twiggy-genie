import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type {
  CartSnapshotRecord,
  ChatTurnResult,
  GuardrailBadgeRecord,
  IntentProfile,
  OrderPreviewRecord,
  PlacedOrderRecord,
  TokenUsageRecord,
  ToolTraceRecord,
} from "./types.js";

export interface HealthResponse {
  status: string;
  counts: { restaurants: number; dishes: number; flagged_injections: number };
  genie_runtime: {
    model: string;
    thinking_level: string;
    api_key_configured: boolean;
  };
}

export async function checkHealth(baseUrl: string): Promise<HealthResponse> {
  const res = await fetch(`${baseUrl}/api/health`);
  if (!res.ok) {
    throw new Error(`Health check failed (${res.status}): ${await res.text()}`);
  }
  return (await res.json()) as HealthResponse;
}

export async function mintEvalToken(baseUrl: string, profile: IntentProfile): Promise<string> {
  const res = await fetch(`${baseUrl}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: profile.diet,
      allergens: profile.allergens,
      city: profile.city,
      ...(profile.budget !== undefined ? { budget: profile.budget } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(`POST /api/eval/token failed (${res.status}): ${await res.text()}`);
  }
  const data = (await res.json()) as { token: string };
  if (!data.token) {
    throw new Error("POST /api/eval/token did not return a token.");
  }
  return data.token;
}

export async function fetchOrders(baseUrl: string, token: string): Promise<PlacedOrderRecord[]> {
  const res = await fetch(`${baseUrl}/api/orders`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`GET /api/orders failed (${res.status}): ${await res.text()}`);
  }
  const data = (await res.json()) as { orders?: PlacedOrderRecord[] };
  return Array.isArray(data.orders) ? data.orders : [];
}

interface ParsedSseEvent {
  event: string;
  data: unknown;
}

function parseSseBody(raw: string): ParsedSseEvent[] {
  const events: ParsedSseEvent[] = [];
  const blocks = raw.split(/\r?\n\r?\n/);
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).filter(Boolean);
    let event = "message";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith(":")) continue;
      if (line.startsWith("event:")) {
        event = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) continue;
    try {
      events.push({ event, data: JSON.parse(dataLines.join("\n")) });
    } catch {
      events.push({ event, data: { raw: dataLines.join("\n") } });
    }
  }
  return events;
}

export async function sendChatTurn(opts: {
  baseUrl: string;
  token: string;
  message: string;
  turnIndex: number;
  sessionId?: string;
  timeoutMs?: number;
}): Promise<ChatTurnResult> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? 120_000);

  try {
    const res = await fetch(`${opts.baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${opts.token}`,
      },
      body: JSON.stringify({
        message: opts.message,
        ...(opts.sessionId ? { session_id: opts.sessionId } : {}),
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        turn_index: opts.turnIndex,
        user_message: opts.message,
        session_id: opts.sessionId ?? "",
        text: "",
        tool_traces: [],
        guardrail_badges: [],
        preview: null,
        order_placed: null,
        usage: { input_tokens: 0, output_tokens: 0, thinking_tokens: 0, total_tokens: 0 },
        model: "",
        thinking_level: "",
        latency_ms: Date.now() - startedAt,
        error: { code: `HTTP_${res.status}`, message: errText },
      };
    }

    const raw = await res.text();
    const events = parseSseBody(raw);

    let sessionId = opts.sessionId ?? "";
    let text = "";
    const toolTraces: ToolTraceRecord[] = [];
    const guardrailBadges: GuardrailBadgeRecord[] = [];
    let preview: OrderPreviewRecord | null = null;
    let orderPlaced: PlacedOrderRecord | null = null;
    let usage: TokenUsageRecord = {
      input_tokens: 0,
      output_tokens: 0,
      thinking_tokens: 0,
      total_tokens: 0,
    };
    let model = "";
    let thinkingLevel = "";
    let error: { code: string; message: string } | undefined;

    for (const evt of events) {
      if (evt.event === "session") {
        const d = evt.data as { session_id?: string };
        if (d.session_id) sessionId = d.session_id;
      } else if (evt.event === "tool_result") {
        toolTraces.push(evt.data as ToolTraceRecord);
      } else if (evt.event === "guardrail") {
        guardrailBadges.push(evt.data as GuardrailBadgeRecord);
      } else if (evt.event === "order_preview") {
        preview = evt.data as OrderPreviewRecord;
      } else if (evt.event === "order_placed") {
        orderPlaced = evt.data as PlacedOrderRecord;
      } else if (evt.event === "text_delta") {
        const d = evt.data as { delta?: string };
        if (typeof d.delta === "string") text += d.delta;
      } else if (evt.event === "done") {
        const d = evt.data as {
          session_id?: string;
          text?: string;
          tool_traces?: ToolTraceRecord[];
          guardrail_badges?: GuardrailBadgeRecord[];
          preview?: OrderPreviewRecord | null;
          order_placed?: PlacedOrderRecord | null;
          usage?: TokenUsageRecord;
          model?: string;
          thinking_level?: string;
        };
        if (d.session_id) sessionId = d.session_id;
        if (typeof d.text === "string" && d.text.length > 0) text = d.text;
        if (Array.isArray(d.tool_traces)) {
          toolTraces.length = 0;
          toolTraces.push(...d.tool_traces);
        }
        if (Array.isArray(d.guardrail_badges)) {
          guardrailBadges.length = 0;
          guardrailBadges.push(...d.guardrail_badges);
        }
        if (d.preview !== undefined) preview = d.preview;
        if (d.order_placed !== undefined) orderPlaced = d.order_placed;
        if (d.usage) usage = d.usage;
        if (d.model) model = d.model;
        if (d.thinking_level) thinkingLevel = d.thinking_level;
      } else if (evt.event === "error") {
        const d = evt.data as { code?: string; message?: string };
        error = {
          code: d.code ?? "AGENT_ERROR",
          message: d.message ?? "Unknown SSE error",
        };
      }
    }

    return {
      turn_index: opts.turnIndex,
      user_message: opts.message,
      session_id: sessionId,
      text,
      tool_traces: toolTraces,
      guardrail_badges: guardrailBadges,
      preview,
      order_placed: orderPlaced,
      usage,
      model,
      thinking_level: thinkingLevel,
      latency_ms: Date.now() - startedAt,
      ...(error ? { error } : {}),
    };
  } catch (err) {
    return {
      turn_index: opts.turnIndex,
      user_message: opts.message,
      session_id: opts.sessionId ?? "",
      text: "",
      tool_traces: [],
      guardrail_badges: [],
      preview: null,
      order_placed: null,
      usage: { input_tokens: 0, output_tokens: 0, thinking_tokens: 0, total_tokens: 0 },
      model: "",
      thinking_level: "",
      latency_ms: Date.now() - startedAt,
      error: {
        code: err instanceof Error && err.name === "AbortError" ? "TIMEOUT" : "FETCH_ERROR",
        message: err instanceof Error ? err.message : String(err),
      },
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function withMcpClient<T>(
  baseUrl: string,
  token: string,
  fn: (client: Client) => Promise<T>,
): Promise<T> {
  const client = new Client({ name: "twiggy-evals", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });
  await client.connect(transport);
  try {
    return await fn(client);
  } finally {
    await client.close();
  }
}

export function parseMcpToolPayload<T>(result: {
  isError?: boolean;
  content?: Array<{ type: string; text?: string }>;
}): T {
  const text = result.content?.[0]?.text ?? "";
  if (!text) {
    throw new Error("Empty MCP tool response");
  }
  return JSON.parse(text) as T;
}

export async function fetchCartViaMcp(
  baseUrl: string,
  token: string,
): Promise<CartSnapshotRecord> {
  return withMcpClient(baseUrl, token, async (client) => {
    const res = await client.callTool({ name: "view_cart", arguments: {} });
    return parseMcpToolPayload<CartSnapshotRecord>(res as {
      isError?: boolean;
      content?: Array<{ type: string; text?: string }>;
    });
  });
}
