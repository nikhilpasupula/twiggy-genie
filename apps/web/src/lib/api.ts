import type {
  CartSnapshot,
  ChatSessionSummary,
  City,
  Diet,
  GuardrailLog,
  HealthResponse,
  PlacedOrderSummary,
  PreviewOrderResponse,
  RestaurantMenuResponse,
  SearchRestaurantsResponse,
  SuggestionsResponse,
  TrackedOrder,
  UserProfile,
} from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:3001";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    const errBody = (json as { error?: { code?: string; message?: string; details?: unknown } })
      ?.error;
    throw new ApiError(
      res.status,
      errBody?.code || "HTTP_ERROR",
      errBody?.message || `Request failed (${res.status})`,
      errBody?.details,
    );
  }

  return json as T;
}

export async function fetchHealth() {
  return apiFetch<HealthResponse>("/api/health");
}

export async function login(email: string, password: string) {
  return apiFetch<{ token: string; user: UserProfile }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function signup(payload: {
  email: string;
  password: string;
  name: string;
  address: string;
  city: City;
  diet: Diet;
  allergens: string[];
  budget: number | null;
}) {
  return apiFetch<{ token: string; user: UserProfile }>("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function mintEvalToken(payload: {
  diet: Diet;
  allergens: string[];
  city: City;
  budget?: number | null;
  name?: string;
  address?: string;
}) {
  return apiFetch<{ token: string }>("/api/eval/token", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchProfile(token: string) {
  return apiFetch<{ user: UserProfile }>("/api/profile", {}, token);
}

export async function updateProfileApi(
  token: string,
  payload: {
    name?: string;
    address?: string;
    city?: City;
    diet?: Diet;
    allergens?: string[];
    budget?: number | null;
  },
) {
  return apiFetch<{ user: UserProfile }>(
    "/api/profile",
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
    token,
  );
}

export async function fetchSuggestions(token: string) {
  return apiFetch<SuggestionsResponse>("/api/suggestions", {}, token);
}

export interface RestaurantSearchQuery {
  q?: string;
  city?: City;
  cuisine?: string;
  max_price?: number;
  min_rating?: number;
  max_eta?: number;
  spice_min?: number;
  spice_max?: number;
  diet?: Diet;
  exclude_allergens?: string[];
  include_closed?: boolean;
  sort_by?: "relevance" | "rating" | "eta" | "price_asc" | "price_desc";
  limit?: number;
}

export async function fetchRestaurants(
  params: RestaurantSearchQuery = {},
  token?: string | null,
) {
  const sp = new URLSearchParams();
  if (params.q?.trim()) sp.set("q", params.q.trim());
  if (params.city) sp.set("city", params.city);
  if (params.cuisine) sp.set("cuisine", params.cuisine);
  if (params.max_price !== undefined) sp.set("max_price", String(params.max_price));
  if (params.min_rating !== undefined) sp.set("min_rating", String(params.min_rating));
  if (params.max_eta !== undefined) sp.set("max_eta", String(params.max_eta));
  if (params.spice_min !== undefined) sp.set("spice_min", String(params.spice_min));
  if (params.spice_max !== undefined) sp.set("spice_max", String(params.spice_max));
  if (params.diet) sp.set("diet", params.diet);
  if (params.exclude_allergens?.length) {
    sp.set("exclude_allergens", params.exclude_allergens.join(","));
  }
  if (params.include_closed !== undefined) {
    sp.set("include_closed", String(params.include_closed));
  }
  if (params.sort_by) sp.set("sort_by", params.sort_by);
  if (params.limit !== undefined) sp.set("limit", String(Math.min(30, Math.max(1, params.limit))));

  const qs = sp.toString();
  return apiFetch<SearchRestaurantsResponse>(`/api/restaurants${qs ? `?${qs}` : ""}`, {}, token);
}

export async function fetchRestaurantMenu(
  restaurantId: string,
  params: {
    q?: string;
    max_price?: number;
    spice_min?: number;
    spice_max?: number;
    safe_only?: boolean;
    exclude_allergens?: string[];
  } = {},
  token?: string | null,
) {
  const sp = new URLSearchParams();
  if (params.q?.trim()) sp.set("q", params.q.trim());
  if (params.max_price !== undefined) sp.set("max_price", String(params.max_price));
  if (params.spice_min !== undefined) sp.set("spice_min", String(params.spice_min));
  if (params.spice_max !== undefined) sp.set("spice_max", String(params.spice_max));
  if (params.safe_only !== undefined) sp.set("safe_only", String(params.safe_only));
  if (params.exclude_allergens?.length) {
    sp.set("exclude_allergens", params.exclude_allergens.join(","));
  }
  const qs = sp.toString();
  return apiFetch<RestaurantMenuResponse>(
    `/api/restaurants/${encodeURIComponent(restaurantId)}/menu${qs ? `?${qs}` : ""}`,
    {},
    token,
  );
}

export async function fetchCart(token: string) {
  return apiFetch<CartSnapshot>("/api/cart", {}, token);
}

export async function addCartItemApi(
  token: string,
  payload: {
    dish_id: string;
    quantity?: number;
    replace_cart?: boolean;
    mode?: "increment" | "set";
  },
) {
  return apiFetch<CartSnapshot>(
    "/api/cart/items",
    {
      method: "POST",
      body: JSON.stringify({
        dish_id: payload.dish_id,
        quantity: payload.quantity ?? 1,
        replace_cart: payload.replace_cart ?? false,
        mode: payload.mode ?? "increment",
      }),
    },
    token,
  );
}

export async function updateCartItemQty(token: string, dishId: string, quantity: number) {
  return apiFetch<CartSnapshot>(
    `/api/cart/items/${encodeURIComponent(dishId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
    },
    token,
  );
}

export async function clearCartApi(token: string) {
  return apiFetch<CartSnapshot>("/api/cart", { method: "DELETE" }, token);
}

export async function previewOrderApi(token: string) {
  return apiFetch<PreviewOrderResponse>("/api/orders/preview", { method: "POST" }, token);
}

export async function placeOrderApi(
  token: string,
  payload: { confirmation_id: string; confirm_high_value?: boolean },
) {
  return apiFetch<PlacedOrderSummary>(
    "/api/orders",
    {
      method: "POST",
      body: JSON.stringify({
        confirmation_id: payload.confirmation_id,
        confirm_high_value: Boolean(payload.confirm_high_value),
      }),
    },
    token,
  );
}

export async function fetchOrders(token: string) {
  return apiFetch<{ orders: TrackedOrder[] }>("/api/orders", {}, token);
}

export async function fetchOrder(token: string, orderId: string) {
  return apiFetch<TrackedOrder>(`/api/orders/${encodeURIComponent(orderId)}`, {}, token);
}

export async function cancelOrderApi(token: string, orderId: string, reason?: string) {
  return apiFetch<{ order_id: string; status: string; cancelled_at: string; reason: string }>(
    `/api/orders/${encodeURIComponent(orderId)}/cancel`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
    },
    token,
  );
}

export async function fetchChatSessions(token: string) {
  return apiFetch<{ sessions: ChatSessionSummary[] }>("/api/chat/sessions", {}, token);
}

export async function fetchChatSessionMessages(token: string, sessionId: string) {
  return apiFetch<{
    session: { id: string; title: string; created_at: string; updated_at: string };
    messages: Array<{
      id: string;
      session_id: string;
      role: "user" | "assistant" | "tool";
      content: Record<string, unknown>;
      created_at: string;
    }>;
  }>(`/api/chat/sessions/${encodeURIComponent(sessionId)}`, {}, token);
}

export async function deleteChatSessionApi(token: string, sessionId: string) {
  return apiFetch<{ deleted: boolean }>(
    `/api/chat/sessions/${encodeURIComponent(sessionId)}`,
    { method: "DELETE" },
    token,
  );
}

export async function fetchGuardrailLogs(token: string, limit = 30) {
  return apiFetch<{ logs: GuardrailLog[] }>(`/api/guardrails/logs?limit=${limit}`, {}, token);
}

export interface ParsedSseEvent {
  event: string;
  data: unknown;
}

/**
 * Consume an authenticated Server-Sent Events stream using fetch() so JWT Bearer
 * tokens are sent securely in the Authorization header (never exposed in URLs).
 */
export async function consumeSseStream(
  path: string,
  options: {
    method?: "GET" | "POST";
    token: string;
    body?: unknown;
    signal?: AbortSignal;
    onEvent: (evt: ParsedSseEvent) => void;
  },
): Promise<void> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? "GET",
    headers: {
      Accept: "text/event-stream",
      Authorization: `Bearer ${options.token}`,
      ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
    cache: "no-store",
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => "");
    let message = `Stream failed (${res.status})`;
    let code = "STREAM_ERROR";
    try {
      const parsed = JSON.parse(errText) as { error?: { code?: string; message?: string } };
      if (parsed.error?.message) message = parsed.error.message;
      if (parsed.error?.code) code = parsed.error.code;
    } catch {
      // keep default
    }
    throw new ApiError(res.status, code, message);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const flushChunk = (rawBlock: string) => {
    const lines = rawBlock.split(/\r?\n/);
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (!line || line.startsWith(":")) continue;
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");
    try {
      options.onEvent({ event: eventName, data: JSON.parse(rawData) });
    } catch {
      options.onEvent({ event: eventName, data: rawData });
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIndex = buffer.indexOf("\n\n");
    while (sepIndex !== -1) {
      const block = buffer.slice(0, sepIndex);
      buffer = buffer.slice(sepIndex + 2);
      flushChunk(block);
      sepIndex = buffer.indexOf("\n\n");
    }
  }

  if (buffer.trim()) {
    flushChunk(buffer);
  }
}
