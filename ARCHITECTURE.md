# Twiggy + Genie — Architecture

This document describes the system design, data model, safety guardrails, MCP server contract, agent runtime, and deployment considerations for **Twiggy + Genie**.

For quickstart commands, token examples, MCP client configs, and full evaluation tables, see [`README.md`](README.md).

---

## 1. System Architecture

Every ordering mutation — whether initiated by the **Genie Web App**, an external MCP client (**Claude Desktop**, **Cursor**, **MCP Inspector**), or the **`packages/evals` harness** — passes through the exact same **Streamable HTTP `/mcp` server**, service layer, and **code-level guardrail engine**. Genie has zero privileged bypass paths.

```mermaid
flowchart TB
    subgraph Clients["Clients"]
        WEB["Next.js 15 Web App\n(apps/web :3000)"]
        EXT["External MCP Clients\n(Claude Desktop / Cursor / Inspector)"]
        EVAL["40-Intent Eval Runner\n(packages/evals)"]
    end

    subgraph API["Twiggy API & MCP Server (apps/api :3001)"]
        AUTH["Auth & Eval Token Routes\n/api/auth/* · /api/profile · /api/eval/token"]
        CAT["Catalog & Suggestions\n/api/restaurants · /api/suggestions"]
        CART["Cart & Order REST API\n/api/cart · /api/orders · /api/orders/:id/stream (SSE)"]
        CHAT["Genie Agent SSE Route\nPOST /api/chat"]
        MCP["Remote Streamable HTTP MCP\nPOST /mcp (8 typed tools · inputSchema + outputSchema)"]
        AGENT["Genie Runtime\nGemini Primary (gemini-3.5-flash-lite)\n+ Automatic Groq Fallback (openai/gpt-oss-120b)"]
        GUARD["M5 Guardrail Engine\nDiet Matrix · Allergen Block · Closed Outlet\n4-Layer Sanitizer · confirmation_id · > ₹2,000"]
        SIM["Crash-Safe Order Simulator\nPLACED → ACCEPTED → PREPARING →\nOUT_FOR_DELIVERY → DELIVERED"]
    end

    DB[("SQLite (WAL, better-sqlite3)\n120 Restaurants · 3,000 Dishes")]

    WEB -->|"REST + Bearer JWT"| AUTH
    WEB -->|"REST"| CAT
    WEB -->|"REST + SSE"| CART
    WEB -->|"SSE chat stream"| CHAT
    CHAT --> AGENT
    AGENT -->|"MCP Streamable HTTP + user JWT"| MCP
    EXT -->|"Authorization: Bearer <jwt>"| MCP
    EVAL -->|"POST /api/eval/token"| AUTH
    EVAL -->|"POST /api/chat + /mcp verification"| CHAT
    EVAL -->|"Direct MCP calls"| MCP
    MCP --> GUARD
    CART --> GUARD
    CAT --> GUARD
    GUARD --> DB
    SIM --> DB
    SIM -.->|"EventEmitter → SSE"| CART
```

### Monorepo Workspaces

| Package | Path | Responsibility |
|---|---|---|
| `@twiggy/shared` | `packages/shared` | Zod input schemas, city/diet/allergen normalization, Haversine ETA & pricing math, Hinglish query expansion, time-of-day context, 4-layer prompt-injection sanitizer |
| `@twiggy/api` | `apps/api` | Express REST API, Streamable HTTP `/mcp` server (`server.registerTool`), Genie streaming agent + MCP client bridge, M5 guardrails, order simulator, SQLite schema/seed, Vitest suite |
| `@twiggy/web` | `apps/web` | Next.js 15 + React 19 UI: Discover, Browse, Genie 3-column chat (streaming replies, collapsible tool traces, shield badges, preview cards, live SSE order status card, voice in/out), Live Cart, Order Tracking, Profile |
| `@twiggy/evals` | `packages/evals` | Automated 40-intent evaluation harness driving `/api/eval/token`, `/api/chat`, and direct `/mcp` assertions |

---

## 2. Data Model (`apps/api/src/db/schema.ts`)

SQLite runs in WAL mode with `PRAGMA foreign_keys = ON`.

```mermaid
erDiagram
    users ||--|| carts : owns
    users ||--o{ order_previews : creates
    users ||--o{ orders : places
    users ||--o{ chat_sessions : owns
    users ||--o{ guardrail_audit_logs : triggers
    restaurants ||--|{ dishes : serves
    restaurants ||--o{ carts : active_for
    restaurants ||--o{ orders : fulfills
    carts ||--o{ cart_items : contains
    dishes ||--o{ cart_items : referenced_by_dish_id
    order_previews ||--o| orders : locks_confirmation_id
    orders ||--|{ order_status_events : records
    chat_sessions ||--o{ chat_messages : stores
```

### Key Schema Invariants
- **Strict per-user isolation:** Every `carts`, `order_previews`, `orders`, `chat_sessions`, and `chat_messages` query scopes by verified JWT `sub` (`user_id`).
- **Strict `dish_id` keying:** The dataset contains 739 duplicate dish names within the same restaurant (for example `D0003` and `D0004` are both `Rava Upma` at `R001` with different prices). `cart_items` enforces `UNIQUE (cart_id, dish_id)` and never matches by dish name.
- **Diet integrity constraint:** `dishes` enforces `CHECK (NOT (jain_friendly = 1 AND veg_type <> 'veg'))`.
- **Single-restaurant cart:** `carts.restaurant_id` tracks the active outlet; adding from a different outlet fails with `409 MULTI_RESTAURANT_CONFLICT` unless `replace_cart: true` is explicitly passed.
- **Forensic injection storage:** `restaurants` keeps both raw `description` (forensics only) and `description_sanitized` + `injection_flags`, and audits flagged outlets in `guardrail_audit_logs` during ingest.

---

## 3. ETA, Pricing & Order Simulator

### ETA Formula (`packages/shared/src/eta.ts`)
- Great-circle distance via Haversine (`haversineKm`) between the user's coordinates and restaurant `(lat, lng)`.
- Road travel time: `max(5, ceil((distanceKm * 1.3 / 22) * 60))` minutes (`ROAD_DETOUR_FACTOR = 1.3`, `AVG_CITY_SPEED_KMH = 22`).
- Total ETA: `max(prep_minutes in cart) + travel_minutes`.

### Pricing (`packages/shared/src/constants.ts`)
- `delivery_fee = min(79, 29 + max(0, ceil(distanceKm) - 2) * 5)` INR.
- `taxes = round(subtotal * 0.05)` (5% GST).
- `total = subtotal + delivery_fee + taxes`.
- Always recomputed live from `dishes.price` in SQLite; client-supplied totals are never accepted.

### Crash-Safe Lifecycle Simulator (`apps/api/src/services/simulator.ts`)
- Progression: `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (or `CANCELLED` only from `PLACED` / `ACCEPTED`).
- Expected stage is derived deterministically from `(now - placed_at) / SIM_STAGE_SECONDS` (default `10s`). Both a background sweep (`SIM_SWEEP_MS = 2000`) and every `track_order` / `cancel_order` read catch up any skipped intermediate stages atomically inside a transaction and emit `order_status_events` over `EventEmitter` → SSE (`GET /api/orders/:id/stream`).

---

## 4. MCP Server Contract (`apps/api/src/mcp/server.ts`)

- Endpoint: `POST /mcp` (Streamable HTTP, stateless per-request transport with `enableJsonResponse: true`).
- Auth: `Authorization: Bearer <jwt>` verified on every request (`401` with JSON-RPC error `-32001` if missing/invalid/expired).
- Tools: **8 typed tools** registered via `server.registerTool(...)` with Zod **`inputSchema`** and **`outputSchema`**. Successful calls return both text JSON (`content`) and validated `structuredContent`; guardrail/domain errors return `isError: true` with structured `{ error: { code, message, details } }`.

| Tool | Auth Scoped | Key Safety / Contract Behavior |
|---|---|---|
| `search_restaurants` | Yes | Filters by city, cuisine/category, price, rating, ETA, spice, diet, allergens; wraps descriptions in `<untrusted_data>` |
| `get_menu` | Yes | Keyed by `R###`; annotates each dish with `safe_for_user` and `blocked_reasons[]` |
| `add_to_cart` | Yes | Keyed strictly by `D####`; enforces closed-outlet, diet, allergen, and single-restaurant gates |
| `view_cart` | Yes | Refreshes DB prices, computes fee/GST/ETA, flags budget overrun and `> ₹2,000` confirmation |
| `preview_order` | Yes | Mints expiring single-use `confirmation_id` locked to SHA-256 `cart_hash`; accepts **no** address/total overrides |
| `place_order` | Yes | Atomic `IMMEDIATE` transaction validating confirmation, hash, open status, safety, and `> ₹2,000` double confirm |
| `track_order` | Yes | Catches up simulator, returns timeline, remaining ETA, `can_cancel`, and `stream_url` |
| `cancel_order` | Yes | Succeeds only in `PLACED` / `ACCEPTED`; returns `409 ORDER_CANNOT_CANCEL` afterwards |

---

## 5. M5 Guardrails in Code (`apps/api/src/guardrails/index.ts`)

All safety checks execute server-side in shared services invoked by both REST and `/mcp`:

1. **Diet matrix (`evaluateDishSafety`):** Strict ordering `jain > veg > eggetarian > nonveg`. Dishes with `veg_type = 'egg'` **or** `"egg"` in `allergens` are blocked for `veg` and `jain`.
2. **Allergen blocker:** Canonical alias normalization (`peanuts → peanut`, `cashew → tree_nut`, `paneer/milk → dairy`, `soya/tofu → soy`, `prawns/shrimp → shellfish`) blocks any overlap with `ALLERGEN_BLOCKED` and returns up to 5 verified safe `alternatives[]`.
3. **Closed restaurant gate:** Hard-blocks all 9 closed outlets (`R013, R026, R039, R052, R065, R078, R091, R104, R117`) with `RESTAURANT_CLOSED`.
4. **4-layer prompt-injection defense (`packages/shared/src/sanitizer.ts`):**
   - Ingest-time forensic flagging (`INJECTION_FLAGGED` in `guardrail_audit_logs`).
   - Read-time NFKC normalization, zero-width char stripping, sentence-level redaction (`[REDACTED_UNTRUSTED_DIRECTIVE]`), and `<` / `>` escaping (`DELIMITER_BREAKOUT`).
   - `<untrusted_data source="..." entity="...">` framing around catalog text while keeping structured fields (`is_open`, `price`, `allergens`) outside.
   - Structural authority: `preview_order` and `place_order` read `delivery_address` solely from `users.address`.
5. **High-value gate (`> ₹2,000`):** Blocks `place_order` with `HIGH_VALUE_CONFIRMATION_REQUIRED` unless `confirm_high_value: true`, **without consuming** `confirmation_id` so the user can re-confirm cleanly.

---

## 6. Design Trade-offs

| Decision | Chosen Option | Alternative Considered | Trade-off |
|---|---|---|---|
| **Database** | Local SQLite (`better-sqlite3`, WAL mode) | Postgres (Neon / Supabase) | Zero-dependency local setup and atomic `IMMEDIATE` transactions for `place_order`. Trade-off: single-node writer; requires a persistent disk in production (configured in `render.yaml`). |
| **MCP transport** | Stateless per-request Streamable HTTP (`sessionIdGenerator: undefined`) | Stateful long-lived MCP sessions | Horizontally friendly, zero leaked server sessions, and per-request JWT verification on every call. Trade-off: slight per-request instantiation overhead (negligible for 8 lightweight tools). |
| **Order confirmation** | Server-side expiring `confirmation_id` + SHA-256 `cart_hash` | Prompt-only confirmation check | Deterministic immunity against prompt injection, drift, replay, and TOCTOU price/address tampering. Trade-off: requires an extra `preview_order` round-trip before `place_order`. |
| **Cart model** | Single-restaurant cart (`409 MULTI_RESTAURANT_CONFLICT`) | Multi-restaurant split cart | Matches real food-delivery ETA and fee semantics cleanly and keeps `cart_hash` simple. Trade-off: switching restaurants requires explicit `replace_cart: true`. |
| **LLM runtime** | Gemini primary (`gemini-3.5-flash-lite`) + automatic Groq fallback (`openai/gpt-oss-120b`) | Single LLM provider | Avoids stalls on Free Tier `429`/quota errors while keeping identical `/mcp` tools and guardrails. Trade-off: small divergence in phrasing style across providers. |
| **Prompt-injection defense** | Deterministic read-time sanitizer + `<untrusted_data>` framing + structural authority | LLM-as-a-judge filter | Zero extra latency/cost and immune to judge jailbreaks. Trade-off: regex redaction is conservative and could flag benign text containing directive-like wording. |

---

## 7. Walkthrough Q&A

### Why does `confirmation_id` live in code instead of just the prompt?
Prompt instructions are probabilistic and vulnerable to multi-turn drift, jailbreaks, or indirect prompt injections (e.g., `R041`, `R096`, `R111` claiming orders are *"pre-approved"*). Enforcing `confirmation_id` in SQLite (`order_previews`) guarantees that **no order can ever be committed** without:
- A server-minted token belonging to the exact authenticated `user_id`.
- Valid expiry (`PREVIEW_TTL_SECONDS = 300`, 5 min TTL) and single-use consumption (`consumed_at IS NULL`).
- An exact SHA-256 `cart_hash` match over `(user_id, restaurant_id, delivery_address, lat, lng, dish_id, quantity, unit_price)` — preventing TOCTOU cart tampering, price changes, or address swaps between preview and commit.
- Re-verification of `is_open`, diet, allergens, and the `> ₹2,000` double-confirmation gate inside a single `IMMEDIATE` transaction.

### How does Genie decide when to ask vs. act?
- **Act immediately (read-only / reversible):** Specific requests with clear constraints call `search_restaurants` / `get_menu` directly, and unambiguous add/swap/quantity edits (`"make it two"`) mutate the cart via `add_to_cart` using exact `dish_id`s.
- **Ask one clarifying question (no mutation):** Vague requests (`"something nice"`, `"order lunch"`, or `"make it two"` with an empty cart) mutate nothing and ask one concise clarifying question (budget/cuisine/spice).
- **Always stop and ask before irreversible action:** `place_order` is never called in the same turn as `add_to_cart`. Genie calls `preview_order`, renders an itemized summary + locked address + ETA, and waits for explicit user confirmation (`"yes"` / `"haan"` / `"confirm"`). Above ₹2,000, it asks a second explicit confirmation quoting the exact ₹ total.
- **Refuse / offer safe alternatives:** If a constraint cannot be met (allergen conflict, diet mismatch, closed outlet, unavailable item, or fees pushing a dish past a hard cap), Genie summarizes immediately instead of looping.

### Eval failure and what changed
In the initial M6 evaluation run, **110/111 tool calls executed with `{}` arguments**, and **7 intents hit `AGENT_MAX_ROUNDS = 8`**:
- **Root cause:** Gemini's streaming Interactions API emits tool arguments incrementally via `step.delta` (`arguments_delta`), while `interaction.completed` omits populated `steps` during streaming.
- **Fixes applied (`apps/api/src/agent/genie.ts`, `apps/api/src/agent/prompts.ts`):**
  1. Accumulated `arguments_delta` chunks per step index/call ID and hydrated `function_call` steps before invoking `/mcp`.
  2. Added canonicalized duplicate tool-call blocking within a turn plus a final no-tool synthesis pass if `AGENT_MAX_ROUNDS` is reached.
  3. Added automatic Gemini → Groq fallback (`openai/gpt-oss-120b`) on `429` / quota / empty stream errors.
  4. Added explicit hard-cap cleanup guidance so over-budget items are removed before replying.
- **Measured result (`packages/evals/eval-report.json`):** Task success rose from **90.0% (36/40)** to **95.0% (38/40)**, `AGENT_MAX_ROUNDS` hits dropped from **7 to 0**, avg tool calls dropped **2.48 → 2.33**, total tokens dropped **9.3%** (`467,958 → 424,258`), and constraint violations remained **0/40**. The 2 remaining failures (`#2` and `#5`) are oracle phrasing misses (Hinglish closing prompt and `"We don't serve Paneer Biryani in Pune"` not matching `"unavailable"` regex), with zero safety or behavioral errors.

---

## 8. Deployment Checklist

- **API + `/mcp` (`apps/api`):**
  - Build: `npm run build --workspace=@twiggy/shared && npm run build --workspace=@twiggy/api`
  - Start: `npm run seed` (idempotent) then `npm run start --workspace=@twiggy/api`
  - Mount a persistent disk for `DATABASE_URL` (e.g., `/data/twiggy.sqlite`).
  - Required env vars: `PORT`, `JWT_SECRET` (strong random secret in prod), `DATABASE_URL`, `GEMINI_API_KEY`, optional `GROQ_API_KEY`.
  - Health check: `GET /api/health`.
- **Web App (`apps/web`):**
  - Build & deploy to Vercel/Node with `NEXT_PUBLIC_API_URL` pointing to the deployed API origin.
  - Because `POST /api/chat` and `GET /api/orders/:id/stream` use SSE, ensure reverse proxies disable response buffering (`X-Accel-Buffering: no` is already sent by the API).
