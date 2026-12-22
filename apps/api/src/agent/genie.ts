import { GoogleGenAI, type Interactions } from "@google/genai";
import { config } from "../config.js";
import type { SqliteDb } from "../db/index.js";
import type { SafeUser } from "../db/types.js";
import { AppError } from "../lib/errors.js";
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
  const output = num(u.total_output_tokens ?? u.output_tokens ?? u.candidates_tokens);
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
  if (isError || !parsedOutput || typeof parsedOutput !== "object") {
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

    const restaurants = (data.restaurants ?? []).slice(0, 6).map((r) => ({
      id: r.id,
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
        id: d.id,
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
        id: d.id,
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

function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  // Never retry hard daily quota exhaustion — fail fast instead of burning latency/quota
  if (/per day|daily quota|free tier/i.test(msg)) {
    return false;
  }
  return /unusable|fetch failed|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|429|rate limit|RESOURCE_EXHAUSTED|500|502|503|504|overloaded|unavailable/i.test(
    msg,
  );
}

function createGeminiInteractionRunner(apiKey: string): InteractionRunner {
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
          tools: tools as unknown as Interactions.Tool[],
          generation_config: {
            thinking_level: thinkingLevel as Interactions.ThinkingLevel,
          },
          stream: true,
        });

        let interactionId: string | undefined;
        let completedSteps: Interactions.Step[] = [];
        const streamedSteps = new Map<number, Interactions.Step>();
        let accumulatedText = "";
        let usage: Partial<TokenUsage> = {};

        for await (const event of stream) {
          if (event.event_type === "interaction.created") {
            const created = event.interaction as { id?: string } | undefined;
            if (created?.id) interactionId = created.id;
          } else if (event.event_type === "step.start") {
            streamedSteps.set(event.index, event.step);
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
            } | undefined;
            if (delta?.type === "text" && typeof delta.text === "string" && delta.text.length > 0) {
              accumulatedText += delta.text;
              emittedText = true;
              onTextDelta(delta.text);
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

        const steps =
          completedSteps.length > 0
            ? completedSteps
            : Array.from(streamedSteps.entries())
                .sort(([a], [b]) => a - b)
                .map(([, step]) => step);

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

        return { interactionId, steps, text: accumulatedText, usage };
      } catch (err) {
        lastError = err;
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

  if (!opts.customInteractionRunner && !config.geminiApiKey) {
    throw new AppError(
      503,
      "GEMINI_API_KEY_MISSING",
      "GEMINI_API_KEY is not configured in .env.",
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
    const runner = opts.customInteractionRunner ?? createGeminiInteractionRunner(config.geminiApiKey);
    const systemInstruction = buildGenieSystemPrompt(db, user);
    const conversationSteps = buildHistorySteps(existingHistory, message);

    const maxRounds = config.agentMaxRounds;
    let previousInteractionId: string | undefined;
    let nextRoundInput: Interactions.Step[] = conversationSteps;

    for (let round = 0; round < maxRounds; round++) {
      onEvent({
        event: "status",
        data: {
          phase: round === 0 ? "thinking" : "generating",
          message: round === 0 ? "Genie is thinking..." : "Reviewing tool results...",
        },
      });

      let roundText = "";
      const result = await runner({
        model: config.geminiModel,
        thinkingLevel: config.geminiThinkingLevel,
        systemInstruction,
        tools: mcp.tools,
        input: previousInteractionId ? nextRoundInput : conversationSteps,
        previousInteractionId,
        onTextDelta: (delta) => {
          if (assistantFullText.length > 0 && roundText.length === 0 && !assistantFullText.endsWith("\n")) {
            assistantFullText += "\n\n";
            onEvent({ event: "text_delta", data: { delta: "\n\n" } });
          }
          roundText += delta;
          assistantFullText += delta;
          onEvent({ event: "text_delta", data: { delta } });
        },
      });

      if (result.interactionId) {
        previousInteractionId = result.interactionId;
      }

      totalUsage.input_tokens += result.usage.input_tokens ?? 0;
      totalUsage.output_tokens += result.usage.output_tokens ?? 0;
      totalUsage.thinking_tokens += result.usage.thinking_tokens ?? 0;
      totalUsage.total_tokens += result.usage.total_tokens ?? 0;

      // Append exact model steps (for client-state fallback / custom test runners)
      conversationSteps.push(...result.steps);

      const functionCalls = result.steps.filter(
        (s): s is Interactions.FunctionCallStep => s.type === "function_call",
      );

      if (functionCalls.length === 0) {
        break;
      }

      const roundResults: Interactions.Step[] = [];

      // Execute each requested tool directly through /mcp
      for (const call of functionCalls) {
        const callId = call.id || `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const toolName = call.name;
        const toolArgs = (call.arguments && typeof call.arguments === "object"
          ? call.arguments
          : {}) as Record<string, unknown>;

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

        const fnResultStep: Interactions.Step = {
          type: "function_result",
          call_id: callId,
          name: toolName,
          is_error: trace.is_error,
          result: compactToolResultForLlm(toolName, parsedOutput, rawText, trace.is_error),
        };
        conversationSteps.push(fnResultStep);
        roundResults.push(fnResultStep);
      }

      nextRoundInput = roundResults;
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
      model: config.geminiModel,
      thinking_level: config.geminiThinkingLevel,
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
      model: config.geminiModel,
      thinking_level: config.geminiThinkingLevel,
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
