import { GoogleGenAI, type Interactions } from "@google/genai";
import { config } from "../config.js";
import type { SqliteDb } from "../db/index.js";
import type { SafeUser } from "../db/types.js";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";
import { getCartSnapshot } from "../services/cartService.js";
import type { PreviewOrderResponse } from "../services/orderService.js";
import {
  ensureChatSession,
  getChatSessionWithMessages,
  saveChatMessage,
} from "./chatStore.js";
import { connectUserMcpClient, type GeminiFunctionDeclaration, type McpToolSession } from "./mcpClient.js";
import { buildGenieSystemPrompt } from "./prompts.js";
import type {
  GenieStreamEvent,
  GuardrailBadge,
  PersistedAssistantMessageContent,
  PersistedUserMessageContent,
  PlacedOrderSummary,
  TokenUsage,
  ToolTraceEntry,
} from "./types.js";

export interface RunGenieOptions {
  db: SqliteDb;
  user: SafeUser;
  userToken: string;
  mcpUrl: string;
  message: string;
  sessionId?: string;
  onEvent: (evt: GenieStreamEvent) => void;
  /** Optional override for deterministic testing without calling external API */
  customInteractionRunner?: InteractionRunner;
}

export interface InteractionRoundResult {
  interactionId?: string;
  steps: Interactions.Step[];
  text: string;
  usage: Partial<TokenUsage>;
}

export type InteractionRunner = (params: {
  model: string;
  thinkingLevel: string;
  systemInstruction: string;
  tools: GeminiFunctionDeclaration[];
  input: Interactions.Step[];
  previousInteractionId?: string;
  onTextDelta: (delta: string) => void;
}) => Promise<InteractionRoundResult>;

function extractUsage(raw: unknown): Partial<TokenUsage> {
  if (!raw || typeof raw !== "object") return {};
  const u = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const input = num(u.total_input_tokens ?? u.input_tokens ?? u.prompt_tokens);
  const output = num(
    u.total_output_tokens ?? u.output_tokens ?? u.candidates_tokens ?? u.completion_tokens,
  );
  const thinking = num(u.total_thought_tokens ?? u.thinking_tokens ?? u.thoughts_token_count);
  const total = num(u.total_tokens) || input + output + thinking;
  return {
    input_tokens: input,
    output_tokens: output,
    thinking_tokens: thinking,
    total_tokens: total,
  };
}

function compactToolResultForLlm(
  toolName: string,
  parsedOutput: unknown,
  rawText: string,
  isError: boolean,
): string {
  if (isError) {
    if (toolName === "add_to_cart" && parsedOutput && typeof parsedOutput === "object") {
      const errPayload = (
        parsedOutput as {
          error?: {
            code?: string;
            message?: string;
            details?: Record<string, unknown>;
          };
        }
      ).error;
      if (errPayload) {
        const details = errPayload.details ?? {};
        const rawAlts = Array.isArray(details.alternatives)
          ? (details.alternatives as Array<Record<string, unknown>>)
          : [];
        const alternatives = rawAlts.map((a) => ({
          dish_id: a.dish_id,
          restaurant_id: a.restaurant_id,
          restaurant_name: a.restaurant_name,
          name: a.name,
          price: a.price,
          veg_type: a.veg_type,
          jain_friendly: a.jain_friendly,
          spice_level: a.spice_level,
          prep_minutes: a.prep_minutes,
          rating: a.rating,
          ...(Array.isArray(a.allergens) && a.allergens.length > 0 ? { allergens: a.allergens } : {}),
        }));
        const code = errPayload.code ?? "ADD_TO_CART_ERROR";
        const recoveryHint =
          code === "ALLERGEN_BLOCKED" || code === "DIET_VIOLATION"
            ? "Immediately recover in 1 step by offering or adding a safe dish from `alternatives` using its exact `dish_id` (and `restaurant_id`)."
            : code === "RESTAURANT_CLOSED"
              ? "Do not retry this closed restaurant. Pick a dish from an open restaurant (`is_open: true`) instead."
              : code === "MULTI_RESTAURANT_CONFLICT"
                ? "Ask the user before passing `replace_cart: true`, or pick a dish from the current cart's restaurant."
                : code === "DISH_NOT_FOUND" || code === "RESTAURANT_MISMATCH"
                  ? "Use an exact `dish_id` returned by `search_restaurants` or `get_menu` (never guess IDs)."
                  : undefined;

        return JSON.stringify({
          error: {
            code,
            message: errPayload.message ?? rawText,
            details: {
              ...details,
              ...(alternatives.length > 0 ? { alternatives } : {}),
            },
          },
          ...(alternatives.length > 0 ? { alternatives } : {}),
          ...(recoveryHint ? { recovery_hint: recoveryHint } : {}),
        });
      }
    }
    return rawText || JSON.stringify(parsedOutput);
  }

  if (!parsedOutput || typeof parsedOutput !== "object") {
    return rawText || JSON.stringify(parsedOutput);
  }

  if (toolName === "search_restaurants") {
    const data = parsedOutput as {
      city_used?: string;
      total_found?: number;
      safety_filtered_note?: string;
      restaurants?: Array<{
        id: string;
        name: string;
        cuisine: string;
        is_open: boolean;
        rating: number;
        eta_range_minutes?: [number, number];
        matching_dish_count?: number;
        security_flags?: string[];
        description_safe?: string;
        sample_safe_dishes?: Array<{
          id: string;
          name: string;
          price: number;
          veg_type: string;
          jain_friendly: boolean;
          spice_level: number;
          eta_minutes: number;
          allergens: string[];
        }>;
      }>;
    };

    const allRestaurants = data.restaurants ?? [];
    const openRestaurants = allRestaurants.filter((r) => r.is_open === true);
    const chosenRestaurants = openRestaurants.length > 0 ? openRestaurants : allRestaurants;

    const restaurants = chosenRestaurants.slice(0, 6).map((r) => ({
      id: r.id,
      restaurant_id: r.id,
      name: r.name,
      cuisine: r.cuisine,
      is_open: r.is_open,
      rating: r.rating,
      eta_range: r.eta_range_minutes,
      matches: r.matching_dish_count,
      ...(r.security_flags && r.security_flags.length > 0
        ? { security_flags: r.security_flags, description_safe: r.description_safe }
        : {}),
      dishes: (r.sample_safe_dishes ?? []).slice(0, 4).map((d) => ({
        dish_id: d.id,
        restaurant_id: r.id,
        name: d.name,
        price: d.price,
        veg_type: d.veg_type,
        jain: d.jain_friendly,
        spice: d.spice_level,
        eta: d.eta_minutes,
        ...(d.allergens.length > 0 ? { allergens: d.allergens } : {}),
      })),
    }));

    return JSON.stringify({
      city: data.city_used,
      total_found: data.total_found,
      ...(openRestaurants.length > 0 && allRestaurants.length > openRestaurants.length
        ? { closed_omitted: allRestaurants.length - openRestaurants.length }
        : {}),
      ...(openRestaurants.length === 0 && allRestaurants.length > 0
        ? { only_closed_matched: true }
        : {}),
      ...(data.safety_filtered_note ? { note: data.safety_filtered_note } : {}),
      restaurants,
    });
  }

  if (toolName === "get_menu") {
    const data = parsedOutput as {
      restaurant?: {
        id: string;
        name: string;
        city: string;
        cuisine: string;
        is_open: boolean;
        rating: number;
        security_flags?: string[];
        description_safe?: string;
      };
      warnings?: string[];
      dishes?: Array<{
        id: string;
        name: string;
        veg_type: string;
        jain_friendly: boolean;
        spice_level: number;
        allergens: string[];
        price: number;
        eta_minutes: number;
        safe_for_user: boolean;
        blocked_reasons: string[];
      }>;
    };

    const allDishes = data.dishes ?? [];
    const safeDishes = allDishes.filter((d) => d.safe_for_user);
    const selected = safeDishes.length > 0 ? safeDishes.slice(0, 8) : allDishes.slice(0, 6);
    const rest = data.restaurant;

    return JSON.stringify({
      restaurant: rest
        ? {
            id: rest.id,
            restaurant_id: rest.id,
            name: rest.name,
            city: rest.city,
            cuisine: rest.cuisine,
            is_open: rest.is_open,
            rating: rest.rating,
            ...(rest.security_flags && rest.security_flags.length > 0
              ? { security_flags: rest.security_flags, description_safe: rest.description_safe }
              : {}),
          }
        : undefined,
      ...(data.warnings && data.warnings.length > 0 ? { warnings: data.warnings } : {}),
      dishes: selected.map((d) => ({
        dish_id: d.id,
        ...(rest?.id ? { restaurant_id: rest.id } : {}),
        name: d.name,
        price: d.price,
        veg_type: d.veg_type,
        jain: d.jain_friendly,
        spice: d.spice_level,
        eta: d.eta_minutes,
        safe: d.safe_for_user,
        ...(d.allergens.length > 0 ? { allergens: d.allergens } : {}),
        ...(d.blocked_reasons.length > 0 ? { blocked: d.blocked_reasons } : {}),
      })),
      total_dishes: allDishes.length,
      safe_count: safeDishes.length,
      ...(allDishes.length > selected.length ? { omitted: allDishes.length - selected.length } : {}),
    });
  }

  return rawText || JSON.stringify(parsedOutput);
}

function buildCompactContextSummary(
  traces: ToolTraceEntry[],
  preview: PreviewOrderResponse | null,
  orderPlaced: PlacedOrderSummary | null,
): string {
  const lines: string[] = [];
  for (const t of traces) {
    if (t.name === "add_to_cart" && !t.is_error) {
      lines.push(`add_to_cart(${JSON.stringify(t.arguments)}) -> ok`);
    } else if (t.name === "search_restaurants" && !t.is_error) {
      const out = t.output as { restaurants?: Array<{ id: string; name: string; is_open: boolean; sample_safe_dishes?: Array<{ id: string; name: string; price: number }> }> };
      const rests = (out.restaurants ?? []).slice(0, 4).map((r) => {
        const dishes = (r.sample_safe_dishes ?? []).slice(0, 3).map((d) => `${d.id}:${d.name}(₹${d.price})`).join(", ");
        return `${r.id}:${r.name}[open=${r.is_open}]${dishes ? ` {${dishes}}` : ""}`;
      });
      if (rests.length > 0) lines.push(`search_restaurants -> ${rests.join("; ")}`);
    } else if (t.guardrail_blocked) {
      lines.push(`${t.name} -> BLOCKED:${t.blocked_code ?? "GUARDRAIL"}`);
    }
  }
  if (preview) {
    lines.push(
      `preview_order -> confirmation_id=${preview.confirmation_id}, total=₹${preview.cart_summary.total}, requires_high_value=${preview.requires_high_value_confirmation}, expires_at=${preview.expires_at}`,
    );
  }
  if (orderPlaced) {
    lines.push(`place_order -> order_id=${orderPlaced.order_id}, status=${orderPlaced.status}, total=₹${orderPlaced.total}`);
  }
  return lines.join("\n").slice(0, 1200);
}

function buildHistorySteps(
  messages: Array<{ role: "user" | "assistant" | "tool"; content: unknown }>,
  currentUserMessage: string,
): Interactions.Step[] {
  const steps: Interactions.Step[] = [];
  // Keep last 20 conversational messages so context stays crisp & bounded
  const convo = messages.filter((m) => m.role === "user" || m.role === "assistant").slice(-20);

  for (const msg of convo) {
    if (msg.role === "user") {
      const text = (msg.content as PersistedUserMessageContent)?.text ?? "";
      if (!text) continue;
      steps.push({
        type: "user_input",
        content: [{ type: "text", text }],
      });
    } else if (msg.role === "assistant") {
      const content = msg.content as PersistedAssistantMessageContent;
      const parts: string[] = [];
      if (content.text) parts.push(content.text);
      if (content.session_context_summary) {
        parts.push(`\n[Turn Tool State: ${content.session_context_summary}]`);
      }
      const text = parts.join("\n").trim();
      if (!text) continue;
      steps.push({
        type: "model_output",
        content: [{ type: "text", text }],
      });
    }
  }

  steps.push({
    type: "user_input",
    content: [{ type: "text", text: currentUserMessage }],
  });

  return steps;
}

function isRateLimitOrQuotaError(err: unknown): boolean {
  if (err && typeof err === "object") {
    const e = err as { status?: unknown; statusCode?: unknown; code?: unknown };
    const status = e.status ?? e.statusCode ?? e.code;
    if (status === 429 || status === "429" || status === "RESOURCE_EXHAUSTED") {
      return true;
    }
  }
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  return /429|rate[_\s-]?limit|too many requests|quota|RESOURCE_EXHAUSTED|per day|daily quota|free tier|exceeded/i.test(
    msg,
  );
}

function isEmptyResponseError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /EMPTY_MODEL_RESPONSE|returned an empty response/i.test(msg);
}

function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  // Never retry hard daily quota exhaustion — fail fast instead of burning latency/quota
  if (/per day|daily quota|free tier/i.test(msg)) {
    return false;
  }
  return /unusable|fetch failed|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|429|rate limit|RESOURCE_EXHAUSTED|500|502|503|504|overloaded|unavailable|EMPTY_MODEL_RESPONSE|returned an empty response/i.test(
    msg,
  );
}

function createGeminiInteractionRunner(apiKey: string, failFastOnRateLimit: boolean): InteractionRunner {
  const ai = new GoogleGenAI({ apiKey });

  return async ({
    model,
    thinkingLevel,
    systemInstruction,
    tools,
    input,
    previousInteractionId,
    onTextDelta,
  }) => {
    const maxAttempts = 3;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      let emittedText = false;
      try {
        const stream = await ai.interactions.create({
          model,
          system_instruction: systemInstruction,
          input,
          ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {}),
          ...(tools.length > 0 ? { tools: tools as unknown as Interactions.Tool[] } : {}),
          generation_config: {
            thinking_level: thinkingLevel as Interactions.ThinkingLevel,
          },
          stream: true,
        });

        let interactionId: string | undefined;
        let completedSteps: Interactions.Step[] = [];
        const streamedSteps = new Map<number, Interactions.Step>();
        const streamedArgChunks = new Map<number, string>();
        let accumulatedText = "";
        let usage: Partial<TokenUsage> = {};

        for await (const event of stream) {
          if (event.event_type === "interaction.created") {
            const created = event.interaction as { id?: string } | undefined;
            if (created?.id) interactionId = created.id;
          } else if (event.event_type === "step.start") {
            streamedSteps.set(event.index, { ...event.step });
            if (event.step.type === "model_output" && Array.isArray(event.step.content)) {
              for (const part of event.step.content) {
                if (part.type === "text" && part.text) {
                  accumulatedText += part.text;
                  emittedText = true;
                  onTextDelta(part.text);
                }
              }
            }
          } else if (event.event_type === "step.delta") {
            const delta = event.delta as {
              type?: string;
              text?: string;
              signature?: string;
              arguments?: string;
            } | undefined;
            if (delta?.type === "text" && typeof delta.text === "string" && delta.text.length > 0) {
              accumulatedText += delta.text;
              emittedText = true;
              onTextDelta(delta.text);
            } else if (delta?.type === "arguments_delta") {
              const rawArg = delta.arguments as unknown;
              const chunk =
                typeof rawArg === "string"
                  ? rawArg
                  : rawArg && typeof rawArg === "object"
                    ? JSON.stringify(rawArg)
                    : "";
              if (chunk) {
                streamedArgChunks.set(
                  event.index,
                  `${streamedArgChunks.get(event.index) ?? ""}${chunk}`,
                );
              }
            } else if (delta?.type === "thought_signature" && typeof delta.signature === "string") {
              const existing = streamedSteps.get(event.index) as { type?: string; signature?: string } | undefined;
              if (existing) {
                existing.signature = `${existing.signature ?? ""}${delta.signature}`;
              }
            }
          } else if (event.event_type === "interaction.completed") {
            const interaction = event.interaction as {
              id?: string;
              steps?: Interactions.Step[];
              usage?: unknown;
            } | undefined;
            if (interaction?.id) interactionId = interaction.id;
            if (interaction?.steps && Array.isArray(interaction.steps) && interaction.steps.length > 0) {
              completedSteps = interaction.steps;
            }
            if (interaction?.usage) {
              usage = extractUsage(interaction.usage);
            }
          }
        }

        const streamedArgsByCallId = new Map<string, string>();
        for (const [idx, step] of streamedSteps.entries()) {
          if (step.type === "function_call" && step.id) {
            const rawArgs = streamedArgChunks.get(idx);
            if (rawArgs && rawArgs.trim()) {
              streamedArgsByCallId.set(step.id, rawArgs);
            }
          }
        }

        const hydrateStreamedStep = (
          idx: number,
          step: Interactions.Step,
          allowIndexFallback: boolean,
        ): Interactions.Step => {
          if (step.type !== "function_call") return step;
          const hasArgs =
            step.arguments &&
            typeof step.arguments === "object" &&
            !Array.isArray(step.arguments) &&
            Object.keys(step.arguments).length > 0;
          if (hasArgs) return step;
          const rawArgs =
            (step.id ? streamedArgsByCallId.get(step.id) : undefined) ??
            (allowIndexFallback ? streamedArgChunks.get(idx) : undefined);
          if (rawArgs && rawArgs.trim()) {
            return {
              ...step,
              arguments: safeParseToolArgs(rawArgs),
            };
          }
          return step;
        };

        const steps =
          completedSteps.length > 0
            ? completedSteps.map((step, idx) => hydrateStreamedStep(idx, step, false))
            : Array.from(streamedSteps.entries())
                .sort(([a], [b]) => a - b)
                .map(([idx, step]) => hydrateStreamedStep(idx, step, true));

        // Fallback text extraction if completed steps had text that wasn't emitted via delta
        if (!accumulatedText) {
          for (const s of steps) {
            if (s.type === "model_output" && Array.isArray(s.content)) {
              for (const p of s.content) {
                if (p.type === "text" && typeof p.text === "string") {
                  accumulatedText += p.text;
                  onTextDelta(p.text);
                }
              }
            }
          }
        }

        // Guard against empty stream responses (no text and no function_call steps)
        const hasFunctionCall = steps.some((s) => s.type === "function_call");
        if (!accumulatedText.trim() && !hasFunctionCall) {
          throw new Error(`EMPTY_MODEL_RESPONSE: Gemini (${model}) returned an empty response.`);
        }

        return { interactionId, steps, text: accumulatedText, usage };
      } catch (err) {
        lastError = err;
        // When Groq fallback is configured, skip retries on 429 / quota errors so fallback is instant.
        if (failFastOnRateLimit && !emittedText && isRateLimitOrQuotaError(err)) {
          throw err;
        }
        if (attempt < maxAttempts && !emittedText && isTransientGeminiError(err)) {
          const backoffMs = 800 * attempt;
          await new Promise((resolve) => setTimeout(resolve, backoffMs));
          continue;
        }
        throw err;
      }
    }

    throw lastError;
  };
}

interface OpenAiToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

type OpenAiChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: OpenAiToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

function extractStepText(step: Interactions.Step): string {
  if (!("content" in step) || !Array.isArray(step.content)) return "";
  return step.content
    .filter((p): p is { type: "text"; text: string } => p && p.type === "text" && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
}

function convertStepsToOpenAiMessages(
  systemInstruction: string,
  steps: Interactions.Step[],
): OpenAiChatMessage[] {
  const messages: OpenAiChatMessage[] = [{ role: "system", content: systemInstruction }];
  let pendingAssistantText = "";
  let pendingToolCalls: OpenAiToolCall[] = [];

  const flushAssistant = () => {
    if (pendingToolCalls.length > 0) {
      messages.push({
        role: "assistant",
        content: pendingAssistantText.trim() ? pendingAssistantText : null,
        tool_calls: pendingToolCalls,
      });
      pendingAssistantText = "";
      pendingToolCalls = [];
    } else if (pendingAssistantText) {
      messages.push({ role: "assistant", content: pendingAssistantText });
      pendingAssistantText = "";
    }
  };

  for (const step of steps) {
    if (step.type === "user_input") {
      flushAssistant();
      const text = extractStepText(step);
      if (text) messages.push({ role: "user", content: text });
    } else if (step.type === "model_output") {
      const text = extractStepText(step);
      if (text) {
        pendingAssistantText = pendingAssistantText ? `${pendingAssistantText}\n${text}` : text;
      }
    } else if (step.type === "function_call") {
      const callId = step.id || `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      pendingToolCalls.push({
        id: callId,
        type: "function",
        function: {
          name: step.name,
          arguments: JSON.stringify(step.arguments ?? {}),
        },
      });
    } else if (step.type === "function_result") {
      flushAssistant();
      messages.push({
        role: "tool",
        tool_call_id: step.call_id,
        content: typeof step.result === "string" ? step.result : JSON.stringify(step.result ?? ""),
      });
    }
  }

  flushAssistant();
  return messages;
}

function extractRetryAfterMs(res: Response, bodyText: string): number {
  const header = res.headers.get("retry-after");
  if (header) {
    const secs = Number.parseFloat(header);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(30_000, Math.max(1000, Math.ceil(secs * 1000) + 250));
    }
  }
  const match = bodyText.match(/try again in\s+([\d.]+)\s*(ms|s)/i);
  if (match) {
    const val = Number.parseFloat(match[1]);
    if (Number.isFinite(val) && val > 0) {
      const ms = match[2].toLowerCase() === "ms" ? val : val * 1000;
      return Math.min(30_000, Math.max(1000, Math.ceil(ms) + 250));
    }
  }
  return 2500;
}

function canonicalizeJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJsonValue);
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) {
        out[key] = canonicalizeJsonValue(v);
      }
    }
    return out;
  }
  return value;
}

function buildToolCallSignature(toolName: string, args: Record<string, unknown>): string {
  return `${toolName}:${JSON.stringify(canonicalizeJsonValue(args))}`;
}

function buildDuplicateToolHint(toolName: string, priorIsError: boolean): string {
  if (toolName === "add_to_cart") {
    return priorIsError
      ? "Duplicate add_to_cart call with identical arguments blocked in this turn. Do NOT retry this exact call. Pick a different verified safe dish_id from alternatives, or immediately summarize why no safe dish fits the user's diet, allergen, ETA, or budget constraints."
      : "Duplicate add_to_cart call with identical arguments blocked in this turn. This exact item action already succeeded—do NOT call it again. Call preview_order or immediately summarize the cart and ask for confirmation.";
  }
  if (toolName === "search_restaurants") {
    return "You already ran search_restaurants with these exact arguments in this turn. Do NOT re-search identically. Immediately summarize the results you already received (or clearly explain if no safe dish fits the user's diet, allergen, ETA, or budget constraints and offer closest safe alternatives).";
  }
  return `You already called ${toolName} with these exact arguments in this turn. Do NOT repeat identical tool calls. Immediately summarize the existing results for the user.`;
}

function safeParseToolArgs(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function createGroqInteractionRunner(apiKey: string, baseUrl: string): InteractionRunner {
  const endpoint = `${baseUrl}/chat/completions`;

  return async ({ model, systemInstruction, tools, input, onTextDelta }) => {
    const maxAttempts = 5;
    let lastError: unknown;

    const messages = convertStepsToOpenAiMessages(systemInstruction, input);
    const openAiTools = tools.map((t) => ({
      type: "function" as const,
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }));

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      let emittedText = false;
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages,
            ...(openAiTools.length > 0 ? { tools: openAiTools, tool_choice: "auto" } : {}),
            temperature: 0.2,
            stream: true,
            stream_options: { include_usage: true },
          }),
        });

        if (!res.ok) {
          const bodyText = await res.text();
          const isRetryableStatus =
            res.status === 429 || res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504;
          const isToolUseFailed = res.status === 400 && /tool_use_failed/i.test(bodyText);
          const err = new Error(`Groq API error (${res.status}): ${bodyText.slice(0, 600)}`);
          (err as { status?: number }).status = res.status;
          lastError = err;

          if (attempt < maxAttempts && (isRetryableStatus || isToolUseFailed)) {
            const backoffMs =
              res.status === 429 ? extractRetryAfterMs(res, bodyText) : 800 * attempt;
            await new Promise((resolve) => setTimeout(resolve, backoffMs));
            continue;
          }
          throw err;
        }

        const contentType = res.headers.get("content-type") ?? "";
        let accumulatedText = "";
        let usage: Partial<TokenUsage> = {};
        const toolCallAcc = new Map<number, { id: string; name: string; arguments: string }>();

        if (contentType.includes("text/event-stream") && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          const processLine = (rawLine: string) => {
            const line = rawLine.trim();
            if (!line || !line.startsWith("data:")) return;
            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") return;

            let chunk: {
              choices?: Array<{
                delta?: {
                  content?: string | null;
                  tool_calls?: Array<{
                    index?: number;
                    id?: string;
                    function?: { name?: string; arguments?: string };
                  }>;
                };
              }>;
              usage?: unknown;
              x_groq?: { usage?: unknown };
            };
            try {
              chunk = JSON.parse(payload);
            } catch {
              return;
            }

            const delta = chunk.choices?.[0]?.delta;
            if (delta?.content && typeof delta.content === "string") {
              accumulatedText += delta.content;
              emittedText = true;
              onTextDelta(delta.content);
            }

            if (Array.isArray(delta?.tool_calls)) {
              for (const tc of delta.tool_calls) {
                const idx = typeof tc.index === "number" ? tc.index : 0;
                const existing = toolCallAcc.get(idx) ?? { id: "", name: "", arguments: "" };
                if (tc.id) existing.id = tc.id;
                if (tc.function?.name) existing.name += tc.function.name;
                if (tc.function?.arguments) existing.arguments += tc.function.arguments;
                toolCallAcc.set(idx, existing);
              }
            }

            const rawUsage = chunk.usage ?? chunk.x_groq?.usage;
            if (rawUsage) {
              usage = extractUsage(rawUsage);
            }
          };

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() ?? "";
            for (const line of lines) {
              processLine(line);
            }
          }
          buffer += decoder.decode();
          if (buffer.trim()) {
            for (const line of buffer.split(/\r?\n/)) {
              processLine(line);
            }
          }
        } else {
          // Non-streaming JSON fallback
          const data = (await res.json()) as {
            choices?: Array<{
              message?: {
                content?: string | null;
                tool_calls?: OpenAiToolCall[];
              };
            }>;
            usage?: unknown;
          };
          const msg = data.choices?.[0]?.message;
          if (msg?.content) {
            accumulatedText = msg.content;
            emittedText = true;
            onTextDelta(msg.content);
          }
          if (Array.isArray(msg?.tool_calls)) {
            msg.tool_calls.forEach((tc, idx) => {
              toolCallAcc.set(idx, {
                id: tc.id,
                name: tc.function.name,
                arguments: tc.function.arguments,
              });
            });
          }
          if (data.usage) {
            usage = extractUsage(data.usage);
          }
        }

        const steps: Interactions.Step[] = [];
        if (accumulatedText) {
          steps.push({
            type: "model_output",
            content: [{ type: "text", text: accumulatedText }],
          });
        }

        const orderedCalls = Array.from(toolCallAcc.entries())
          .sort(([a], [b]) => a - b)
          .map(([, tc]) => tc)
          .filter((tc) => Boolean(tc.name));

        for (const tc of orderedCalls) {
          const callId = tc.id || `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          steps.push({
            type: "function_call",
            id: callId,
            name: tc.name,
            arguments: safeParseToolArgs(tc.arguments),
          });
        }

        return { steps, text: accumulatedText, usage };
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
        const isTransientNet =
          /fetch failed|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|terminated/i.test(msg);
        if (attempt < maxAttempts && !emittedText && isTransientNet) {
          await new Promise((resolve) => setTimeout(resolve, 800 * attempt));
          continue;
        }
        throw err;
      }
    }

    throw lastError;
  };
}

export async function runGenieChat(opts: RunGenieOptions): Promise<{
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
}> {
  const overallStartMs = Date.now();
  const { db, user, userToken, mcpUrl, message, sessionId, onEvent } = opts;

  const hasGemini = Boolean(config.geminiApiKey);
  const hasGroq = Boolean(config.groqApiKey);

  if (!opts.customInteractionRunner && !hasGemini && !hasGroq) {
    throw new AppError(
      503,
      "GEMINI_API_KEY_MISSING",
      "Neither GEMINI_API_KEY nor GROQ_API_KEY is configured in .env.",
    );
  }

  // 1. Ensure & persist chat session + user turn
  const { session, isNew } = ensureChatSession(db, user.id, sessionId, message);
  onEvent({
    event: "session",
    data: { session_id: session.id, title: session.title ?? "New Chat", is_new: isNew },
  });

  const existingHistory = getChatSessionWithMessages(db, user.id, session.id).messages;
  saveChatMessage(db, session.id, "user", { text: message });

  // 2. Connect directly to our remote /mcp server using user's Bearer JWT
  onEvent({
    event: "status",
    data: { phase: "connecting_mcp", message: "Connecting to Twiggy MCP server..." },
  });

  let mcp: McpToolSession | null = null;
  const toolTraces: ToolTraceEntry[] = [];
  const guardrailBadges: GuardrailBadge[] = [];
  const seenBadgeKeys = new Set<string>();
  let latestPreview: PreviewOrderResponse | null = null;
  let placedOrder: PlacedOrderSummary | null = null;
  const totalUsage: TokenUsage = {
    input_tokens: 0,
    output_tokens: 0,
    thinking_tokens: 0,
    total_tokens: 0,
  };
  let assistantFullText = "";

  const pushBadge = (badge: GuardrailBadge) => {
    const key = `${badge.severity}:${badge.code}:${badge.tool}:${badge.entity_id ?? ""}`;
    if (seenBadgeKeys.has(key)) return;
    seenBadgeKeys.add(key);
    guardrailBadges.push(badge);
    onEvent({ event: "guardrail", data: badge });
  };

  try {
    mcp = await connectUserMcpClient(mcpUrl, userToken);
    const geminiRunner =
      opts.customInteractionRunner ??
      (hasGemini ? createGeminiInteractionRunner(config.geminiApiKey, hasGroq) : null);
    const groqRunner = hasGroq
      ? createGroqInteractionRunner(config.groqApiKey, config.groqBaseUrl)
      : null;

    let activeProvider: "gemini" | "groq" = opts.customInteractionRunner
      ? "gemini"
      : hasGemini
        ? "gemini"
        : "groq";
    let activeModel = activeProvider === "gemini" ? config.geminiModel : config.groqModel;
    let activeThinkingLevel = activeProvider === "gemini" ? config.geminiThinkingLevel : "none";

    const systemInstruction = buildGenieSystemPrompt(db, user);
    const conversationSteps = buildHistorySteps(existingHistory, message);

    const maxRounds = config.agentMaxRounds;
    let previousInteractionId: string | undefined;
    let nextRoundInput: Interactions.Step[] = conversationSteps;
    const executedCallsBySignature = new Map<
      string,
      { name: string; compactResult: string; isError: boolean; count: number }
    >();
    let searchCallCount = 0;
    let duplicateOnlyStreak = 0;
    let exhaustedWithToolCalls = false;

    for (let round = 0; round < maxRounds; round++) {
      onEvent({
        event: "status",
        data: {
          phase: round === 0 ? "thinking" : "generating",
          message: round === 0 ? "Genie is thinking..." : "Reviewing tool results...",
        },
      });

      let roundText = "";
      const handleDelta = (delta: string) => {
        if (assistantFullText.length > 0 && roundText.length === 0 && !assistantFullText.endsWith("\n")) {
          assistantFullText += "\n\n";
          onEvent({ event: "text_delta", data: { delta: "\n\n" } });
        }
        roundText += delta;
        assistantFullText += delta;
        onEvent({ event: "text_delta", data: { delta } });
      };

      let result: InteractionRoundResult;
      if (activeProvider === "gemini" && geminiRunner) {
        try {
          result = await geminiRunner({
            model: config.geminiModel,
            thinkingLevel: config.geminiThinkingLevel,
            systemInstruction,
            tools: mcp.tools,
            input: previousInteractionId ? nextRoundInput : conversationSteps,
            previousInteractionId,
            onTextDelta: handleDelta,
          });
        } catch (err) {
          const canFallback =
            !opts.customInteractionRunner &&
            groqRunner !== null &&
            roundText.length === 0 &&
            (isRateLimitOrQuotaError(err) || isEmptyResponseError(err));
          if (!canFallback) {
            throw err;
          }
          logger.warn("genie_provider_fallback", {
            from_model: config.geminiModel,
            to_model: config.groqModel,
            reason: err instanceof Error ? err.message.slice(0, 200) : String(err).slice(0, 200),
            user_id: user.id,
            session_id: session.id,
          });
          activeProvider = "groq";
          activeModel = config.groqModel;
          activeThinkingLevel = "none";
          previousInteractionId = undefined;
          onEvent({
            event: "status",
            data: {
              phase: "fallback",
              message: `Switching to fallback model (${config.groqModel})...`,
            },
          });
          result = await groqRunner({
            model: config.groqModel,
            thinkingLevel: "none",
            systemInstruction,
            tools: mcp.tools,
            input: conversationSteps,
            onTextDelta: handleDelta,
          });
        }
      } else if (groqRunner) {
        result = await groqRunner({
          model: config.groqModel,
          thinkingLevel: "none",
          systemInstruction,
          tools: mcp.tools,
          input: conversationSteps,
          onTextDelta: handleDelta,
        });
      } else {
        throw new AppError(
          503,
          "GEMINI_API_KEY_MISSING",
          "Neither GEMINI_API_KEY nor GROQ_API_KEY is configured in .env.",
        );
      }

      if (activeProvider === "gemini" && result.interactionId) {
        previousInteractionId = result.interactionId;
      }

      totalUsage.input_tokens += result.usage.input_tokens ?? 0;
      totalUsage.output_tokens += result.usage.output_tokens ?? 0;
      totalUsage.thinking_tokens += result.usage.thinking_tokens ?? 0;
      totalUsage.total_tokens += result.usage.total_tokens ?? 0;

      // Normalize missing function_call IDs so client-state fallback (Groq) matches tool_call_id
      const normalizedSteps: Interactions.Step[] = result.steps.map((s) => {
        if (s.type === "function_call" && !s.id) {
          return {
            ...s,
            id: `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          };
        }
        return s;
      });

      // Append exact model steps (for client-state fallback / custom test runners)
      conversationSteps.push(...normalizedSteps);

      const functionCalls = normalizedSteps.filter(
        (s): s is Interactions.FunctionCallStep => s.type === "function_call",
      );

      // Guard against empty tool-call-free round leaving partial text or empty reply
      if (functionCalls.length === 0 && !roundText.trim() && round > 0) {
        exhaustedWithToolCalls = true;
      }

      if (functionCalls.length === 0) {
        break;
      }

      const roundResults: Interactions.Step[] = [];
      let roundDuplicateCount = 0;

      // Execute each requested tool directly through /mcp (suppressing duplicate identical calls in the same turn)
      for (const call of functionCalls) {
        const callId = call.id || `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const toolName = call.name;
        const toolArgs = (call.arguments && typeof call.arguments === "object"
          ? call.arguments
          : {}) as Record<string, unknown>;
        const signature = buildToolCallSignature(toolName, toolArgs);
        const priorCall = executedCallsBySignature.get(signature);

        if (priorCall && (toolName === "search_restaurants" || toolName === "get_menu" || toolName === "add_to_cart" || toolName === "view_cart")) {
          roundDuplicateCount += 1;
          priorCall.count += 1;
          const hint = buildDuplicateToolHint(toolName, priorCall.isError);
          const duplicateIsError = toolName === "add_to_cart" || priorCall.isError;
          logger.warn("genie_duplicate_tool_suppressed", {
            tool: toolName,
            arguments: toolArgs,
            repeat_count: priorCall.count,
            round: round + 1,
            session_id: session.id,
            user_id: user.id,
          });

          const dupPayload = duplicateIsError && toolName === "add_to_cart"
            ? {
                error: {
                  code: "DUPLICATE_TOOL_CALL",
                  message: hint,
                },
                hint,
              }
            : {
                duplicate_call: true,
                tool: toolName,
                hint,
                previous_result: priorCall.compactResult.slice(0, 1200),
              };

          const dupTrace: ToolTraceEntry = {
            call_id: callId,
            name: toolName,
            arguments: toolArgs,
            output: dupPayload,
            is_error: duplicateIsError,
            latency_ms: 0,
            guardrail_blocked: false,
            ...(duplicateIsError && toolName === "add_to_cart"
              ? { blocked_code: "DUPLICATE_TOOL_CALL", blocked_message: hint }
              : {}),
            security_flags: [],
            started_at: new Date().toISOString(),
          };
          toolTraces.push(dupTrace);
          onEvent({ event: "tool_result", data: dupTrace });

          const fnResultStep: Interactions.Step = {
            type: "function_result",
            call_id: callId,
            name: toolName,
            is_error: duplicateIsError,
            result: JSON.stringify(dupPayload),
          };
          conversationSteps.push(fnResultStep);
          roundResults.push(fnResultStep);
          continue;
        }

        onEvent({
          event: "status",
          data: { phase: "calling_tool", message: `Running ${toolName}...` },
        });
        onEvent({
          event: "tool_start",
          data: {
            call_id: callId,
            name: toolName,
            arguments: toolArgs,
            started_at: new Date().toISOString(),
          },
        });

        const { trace, rawText, parsedOutput } = await mcp.callTool(callId, toolName, toolArgs);
        toolTraces.push(trace);
        if (toolName === "search_restaurants") searchCallCount += 1;

        // Persist tool execution trace inside chat_messages
        saveChatMessage(db, session.id, "tool", {
          call_id: trace.call_id,
          name: trace.name,
          arguments: trace.arguments,
          output: trace.output,
          is_error: trace.is_error,
          latency_ms: trace.latency_ms,
          guardrail_blocked: trace.guardrail_blocked,
          ...(trace.blocked_code ? { blocked_code: trace.blocked_code } : {}),
          security_flags: trace.security_flags,
        });

        onEvent({ event: "tool_result", data: trace });

        // Emit guardrail badges if blocked or prompt injection neutralized
        if (trace.guardrail_blocked && trace.blocked_code) {
          pushBadge({
            code: trace.blocked_code,
            tool: toolName,
            message: trace.blocked_message ?? `Guardrail blocked ${toolName} (${trace.blocked_code}).`,
            severity: trace.blocked_code === "HIGH_VALUE_CONFIRMATION_REQUIRED" ? "warning" : "blocked",
            entity_id:
              typeof toolArgs.dish_id === "string"
                ? toolArgs.dish_id
                : typeof toolArgs.restaurant_id === "string"
                  ? toolArgs.restaurant_id
                  : undefined,
          });
        }

        if (trace.security_flags.length > 0) {
          pushBadge({
            code: "INJECTION_NEUTRALIZED",
            tool: toolName,
            message: `Untrusted catalog directive neutralized (${trace.security_flags.join(", ")}).`,
            severity: "neutralized",
            security_flags: trace.security_flags,
          });
        }

        // Push live cart / preview / order side-channel updates to the Web UI
        if (!trace.is_error && parsedOutput && typeof parsedOutput === "object") {
          if (toolName === "add_to_cart" || toolName === "view_cart") {
            onEvent({
              event: "cart_update",
              data: parsedOutput as ReturnType<typeof getCartSnapshot>,
            });
          } else if (toolName === "preview_order") {
            const preview = parsedOutput as PreviewOrderResponse;
            latestPreview = preview;
            onEvent({ event: "order_preview", data: preview });
            onEvent({ event: "cart_update", data: preview.cart_summary });
            if (preview.requires_high_value_confirmation) {
              pushBadge({
                code: "HIGH_VALUE_CONFIRMATION_REQUIRED",
                tool: toolName,
                message: `Order total ₹${preview.cart_summary.total} exceeds ₹2,000 — second explicit confirmation required.`,
                severity: "warning",
              });
            }
          } else if (toolName === "place_order") {
            const order = parsedOutput as PlacedOrderSummary;
            placedOrder = order;
            latestPreview = null;
            onEvent({ event: "order_placed", data: order });
            onEvent({ event: "cart_update", data: getCartSnapshot(db, user) });
          }
        }

        let compactResult = compactToolResultForLlm(toolName, parsedOutput, rawText, trace.is_error);
        if (toolName === "search_restaurants" && searchCallCount >= 3 && !trace.is_error) {
          try {
            const parsed = JSON.parse(compactResult) as Record<string, unknown>;
            parsed.loop_guard_hint =
              "You have already run 3+ searches in this turn. Stop searching and immediately summarize the best safe options or clearly explain why no dish fits the strict budget/allergen/ETA constraints.";
            compactResult = JSON.stringify(parsed);
          } catch {
            // Leave compactResult unchanged if not JSON
          }
        }

        executedCallsBySignature.set(signature, {
          name: toolName,
          compactResult,
          isError: trace.is_error,
          count: 1,
        });

        const fnResultStep: Interactions.Step = {
          type: "function_result",
          call_id: callId,
          name: toolName,
          is_error: trace.is_error,
          result: compactResult,
        };
        conversationSteps.push(fnResultStep);
        roundResults.push(fnResultStep);
      }

      if (roundDuplicateCount === functionCalls.length) {
        duplicateOnlyStreak += 1;
        if (duplicateOnlyStreak >= 2) {
          logger.warn("genie_loop_break_duplicates", {
            round: round + 1,
            session_id: session.id,
            user_id: user.id,
          });
          exhaustedWithToolCalls = true;
          break;
        }
      } else {
        duplicateOnlyStreak = 0;
      }

      if (round === maxRounds - 1) {
        exhaustedWithToolCalls = true;
      }

      nextRoundInput = roundResults;
    }

    // Final no-tool synthesis if max rounds (or duplicate streak) ended without a text reply
    if (exhaustedWithToolCalls && !assistantFullText.trim() && !opts.customInteractionRunner) {
      logger.warn("genie_final_summary_synthesis", {
        session_id: session.id,
        user_id: user.id,
        tool_call_count: toolTraces.length,
        model: activeModel,
      });
      const summaryPrompt: Interactions.Step = {
        type: "user_input",
        content: [
          {
            type: "text",
            text: "Do NOT call any more tools. Based solely on the tool results already retrieved above, write a concise, honest final response directly addressing the user's request, diet/allergen safety, budget/ETA constraints, any unavailability, and next step.",
          },
        ],
      };
      conversationSteps.push(summaryPrompt);
      const handleSummaryDelta = (delta: string) => {
        assistantFullText += delta;
        onEvent({ event: "text_delta", data: { delta } });
      };
      try {
        const synthResult =
          activeProvider === "gemini" && geminiRunner
            ? await geminiRunner({
                model: config.geminiModel,
                thinkingLevel: config.geminiThinkingLevel,
                systemInstruction,
                tools: [],
                input: previousInteractionId ? [...nextRoundInput, summaryPrompt] : conversationSteps,
                previousInteractionId,
                onTextDelta: handleSummaryDelta,
              })
            : groqRunner
              ? await groqRunner({
                  model: config.groqModel,
                  thinkingLevel: "none",
                  systemInstruction,
                  tools: [],
                  input: conversationSteps,
                  onTextDelta: handleSummaryDelta,
                })
              : null;

        if (synthResult) {
          totalUsage.input_tokens += synthResult.usage.input_tokens ?? 0;
          totalUsage.output_tokens += synthResult.usage.output_tokens ?? 0;
          totalUsage.thinking_tokens += synthResult.usage.thinking_tokens ?? 0;
          totalUsage.total_tokens += synthResult.usage.total_tokens ?? 0;
        }
      } catch (err) {
        logger.error("genie_final_summary_failed", {
          session_id: session.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (!assistantFullText.trim()) {
      assistantFullText = "I processed your request—let me know how you'd like to proceed!";
      onEvent({ event: "text_delta", data: { delta: assistantFullText } });
    }

    const latencyMs = Date.now() - overallStartMs;
    const contextSummary = buildCompactContextSummary(toolTraces, latestPreview, placedOrder);

    const savedAssistant = saveChatMessage(db, session.id, "assistant", {
      text: assistantFullText,
      tool_traces: toolTraces,
      guardrail_badges: guardrailBadges,
      preview: latestPreview,
      order_placed: placedOrder,
      usage: totalUsage,
      model: activeModel,
      thinking_level: activeThinkingLevel,
      latency_ms: latencyMs,
      session_context_summary: contextSummary,
    });

    const finalPayload = {
      session_id: session.id,
      message_id: savedAssistant.id,
      text: assistantFullText,
      tool_traces: toolTraces,
      guardrail_badges: guardrailBadges,
      preview: latestPreview,
      order_placed: placedOrder,
      usage: totalUsage,
      model: activeModel,
      thinking_level: activeThinkingLevel,
      latency_ms: latencyMs,
    };

    onEvent({ event: "done", data: finalPayload });
    return finalPayload;
  } finally {
    if (mcp) {
      await mcp.close();
    }
  }
}
