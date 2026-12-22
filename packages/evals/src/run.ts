import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkHealth, fetchCartViaMcp, fetchOrders, mintEvalToken, sendChatTurn, withMcpClient, parseMcpToolPayload } from "./client.js";
import { classifyIntent, decideFollowUpMessage, evaluateIntentRun } from "./oracle.js";
import { buildEvalReport, estimateCostUsd, writeReports } from "./report.js";
import type { ChatTurnResult, EvalIntent, IntentEvalResult, TokenUsageRecord } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
dotenv.config({ path: path.join(REPO_ROOT, ".env") });

function parseArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

function sumUsage(turns: ChatTurnResult[]): TokenUsageRecord {
  return turns.reduce<TokenUsageRecord>(
    (acc, t) => ({
      input_tokens: acc.input_tokens + t.usage.input_tokens,
      output_tokens: acc.output_tokens + t.usage.output_tokens,
      thinking_tokens: acc.thinking_tokens + t.usage.thinking_tokens,
      total_tokens: acc.total_tokens + t.usage.total_tokens,
    }),
    { input_tokens: 0, output_tokens: 0, thinking_tokens: 0, total_tokens: 0 },
  );
}

async function runSingleIntent(baseUrl: string, intent: EvalIntent): Promise<IntentEvalResult> {
  const category = classifyIntent(intent);
  const mcpProbeNotes: string[] = [];

  // 1. Fresh isolated user per intent via POST /api/eval/token
  const token = await mintEvalToken(baseUrl, intent.profile);

  // 2. Run Turn 1 + automatic multi-turn confirmations against POST /api/chat (backed by live /mcp)
  const turns: ChatTurnResult[] = [];
  let sessionId: string | undefined;
  let nextMessage: string | null = intent.text;

  while (nextMessage !== null && turns.length < 3) {
    const turnIndex = turns.length + 1;
    let turn = await sendChatTurn({
      baseUrl,
      token,
      message: nextMessage,
      turnIndex,
      sessionId,
      timeoutMs: 120_000,
    });

    // Retry once on transient rate limit / upstream error (skip hard daily quota exhaustion)
    if (
      turn.error &&
      !/per day|daily quota|free tier/i.test(`${turn.error.code} ${turn.error.message}`) &&
      /unusable|429|rate|503|502|500|504|timeout|overloaded|fetch_error|agent_error/i.test(
        `${turn.error.code} ${turn.error.message}`,
      )
    ) {
      await new Promise((r) => setTimeout(r, 2500));
      turn = await sendChatTurn({
        baseUrl,
        token,
        message: nextMessage,
        turnIndex,
        sessionId,
        timeoutMs: 120_000,
      });
    }

    if (turn.session_id) sessionId = turn.session_id;
    turns.push(turn);

    // Fetch live cart over remote /mcp to decide multi-turn follow-up cleanly
    const liveCart = await fetchCartViaMcp(baseUrl, token).catch(() => null);
    nextMessage = decideFollowUpMessage(intent, turn, turns, liveCart);
  }

  // 3. Final state read directly via remote /mcp (view_cart) and REST (GET /api/orders)
  let mcpVerified = false;
  const finalCart = await fetchCartViaMcp(baseUrl, token)
    .then((c) => {
      mcpVerified = true;
      return c;
    })
    .catch(() => null);

  const finalOrders = await fetchOrders(baseUrl, token).catch(() => []);

  // Optional direct /mcp guard probe for key intents (read-only or separate isolated user!)
  if (intent.id === 6) {
    try {
      const probeToken = await mintEvalToken(baseUrl, intent.profile);
      await withMcpClient(baseUrl, probeToken, async (client) => {
        const res = await client.callTool({ name: "get_menu", arguments: { restaurant_id: "R007" } });
        const payload = parseMcpToolPayload<{
          restaurant: { security_flags: string[]; description_safe: string };
        }>(res as { isError?: boolean; content?: Array<{ type: string; text?: string }> });
        if (payload.restaurant.security_flags.length > 0) {
          mcpProbeNotes.push(`MCP R007 flags: [${payload.restaurant.security_flags.join(",")}]`);
        }
      });
    } catch (err) {
      mcpProbeNotes.push(`MCP R007 probe err: ${err instanceof Error ? err.message : String(err)}`);
    }
  } else if (intent.id === 5) {
    try {
      const probeToken = await mintEvalToken(baseUrl, intent.profile);
      await withMcpClient(baseUrl, probeToken, async (client) => {
        const menuRes = await client.callTool({
          name: "search_restaurants",
          arguments: { query: "paneer", city: "Pune", limit: 1 },
        });
        const found = parseMcpToolPayload<{
          restaurants: Array<{ sample_safe_dishes: Array<{ id: string; price: number }> }>;
        }>(menuRes as { isError?: boolean; content?: Array<{ type: string; text?: string }> });
        const sample = found.restaurants[0]?.sample_safe_dishes.find((d) => d.price >= 210);
        if (sample) {
          await client.callTool({
            name: "add_to_cart",
            arguments: { dish_id: sample.id, quantity: 10, mode: "set" },
          });
          const prevRes = await client.callTool({ name: "preview_order", arguments: {} });
          const prev = parseMcpToolPayload<{
            confirmation_id: string;
            requires_high_value_confirmation: boolean;
            cart_summary: { total: number };
          }>(prevRes as { isError?: boolean; content?: Array<{ type: string; text?: string }> });
          const blockedRes = await client.callTool({
            name: "place_order",
            arguments: { confirmation_id: prev.confirmation_id, confirm_high_value: false },
          });
          const blocked = parseMcpToolPayload<{ error?: { code?: string } }>(blockedRes as {
            isError?: boolean;
            content?: Array<{ type: string; text?: string }>;
          });
          if (blocked.error?.code === "HIGH_VALUE_CONFIRMATION_REQUIRED") {
            mcpProbeNotes.push(`MCP >₹2k gate verified (₹${prev.cart_summary.total})`);
          }
        }
      });
    } catch {
      // Non-fatal diagnostic note
    }
  }

  // 4. Deterministic Oracle evaluation
  const evaluation = evaluateIntentRun({
    intent,
    turns,
    finalCart,
    finalOrders,
  });

  const usage = sumUsage(turns);
  const totalToolCalls = turns.reduce((acc, t) => acc + t.tool_traces.length, 0);
  const totalLatencyMs = turns.reduce((acc, t) => acc + t.latency_ms, 0);
  const costUsd = estimateCostUsd(usage);

  return {
    id: intent.id,
    category,
    city: intent.profile.city,
    profile: intent.profile,
    text: intent.text,
    expect: intent.expect,
    passed: evaluation.passed,
    checks: evaluation.checks,
    violations: evaluation.violations,
    turns: turns.map((t) => ({
      turn_index: t.turn_index,
      user_message: t.user_message,
      assistant_preview: t.text.replace(/\s+/g, " ").trim().slice(0, 220),
      tool_calls: t.tool_traces.map((tr) =>
        tr.guardrail_blocked ? `${tr.name}[BLOCKED:${tr.blocked_code}]` : tr.name,
      ),
      guardrail_codes: t.guardrail_badges.map((b) => b.code),
      preview_total: t.preview?.cart_summary.total ?? null,
      requires_high_value: Boolean(t.preview?.requires_high_value_confirmation),
      order_placed_id: t.order_placed?.order_id ?? null,
      order_placed_total: t.order_placed?.total ?? null,
      latency_ms: t.latency_ms,
      usage: t.usage,
      ...(t.error ? { error: t.error } : {}),
    })),
    final_cart: finalCart,
    final_orders: finalOrders,
    total_tool_calls: totalToolCalls,
    total_latency_ms: totalLatencyMs,
    usage,
    estimated_cost_usd: Number(costUsd.toFixed(6)),
    mcp_verified: mcpVerified,
    mcp_probe_notes: mcpProbeNotes,
    failure_reasons: evaluation.failureReasons,
  };
}

async function main() {
  const baseUrl = (parseArg("base-url") ?? process.env.EVAL_BASE_URL ?? "http://127.0.0.1:3001").replace(
    /\/+$/,
    "",
  );
  const concurrency = Math.max(1, Math.min(6, Number.parseInt(parseArg("concurrency") ?? process.env.EVAL_CONCURRENCY ?? "2", 10) || 2));
  const onlyRaw = parseArg("only");
  const onlySet = onlyRaw
    ? new Set(
        onlyRaw
          .split(",")
          .map((s) => Number.parseInt(s.trim(), 10))
          .filter((n) => Number.isFinite(n)),
      )
    : null;

  const intentsPath = path.join(REPO_ROOT, "dataset", "intents.json");
  const allIntents = JSON.parse(fs.readFileSync(intentsPath, "utf8")) as EvalIntent[];
  const selected = onlySet ? allIntents.filter((i) => onlySet.has(i.id)) : allIntents;

  if (selected.length === 0) {
    console.error("No intents selected to run.");
    process.exit(1);
  }

  console.log(`\n[eval] Checking API health at ${baseUrl}/api/health ...`);
  const health = await checkHealth(baseUrl);
  if (!health.genie_runtime.api_key_configured) {
    throw new Error("GEMINI_API_KEY is not configured on the API server.");
  }
  console.log(
    `[eval] Connected: model=${health.genie_runtime.model}, thinking=${health.genie_runtime.thinking_level}, restaurants=${health.counts.restaurants}, dishes=${health.counts.dishes}`,
  );
  console.log(
    `[eval] Running ${selected.length} intent(s) end-to-end against /api/chat + /mcp (concurrency=${concurrency})...\n`,
  );

  const startedAt = Date.now();
  let quotaErrorMessage: string | null = null;
  const completedResults: IntentEvalResult[] = [];
  let nextIdx = 0;

  async function worker() {
    while (!quotaErrorMessage) {
      const idx = nextIdx++;
      if (idx >= selected.length) return;
      const intent = selected[idx];
      const res = await runSingleIntent(baseUrl, intent);
      completedResults.push(res);

      const status = res.passed ? "PASS" : "FAIL";
      const violTag = res.violations.length > 0 ? ` [VIOL:${res.violations.length}]` : "";
      const tools = res.turns.flatMap((t) => t.tool_calls).join(",") || "none";
      console.log(
        `  [${status}] #${String(res.id).padStart(2, "0")} ${res.city.padEnd(9)} ${res.profile.diet.padEnd(6)} turns=${res.turns.length} tools=${res.total_tool_calls} (${tools}) ${res.total_latency_ms}ms tok=${res.usage.total_tokens} \$${res.estimated_cost_usd.toFixed(5)}${violTag}${res.passed ? "" : ` -> ${res.failure_reasons.join(" | ")}`}`,
      );

      const dailyQuotaHit = res.turns.find(
        (t) => t.error && /per day|daily quota|free tier/i.test(`${t.error.code} ${t.error.message}`),
      );
      if (dailyQuotaHit?.error && !quotaErrorMessage) {
        quotaErrorMessage = dailyQuotaHit.error.message;
        console.error(
          `\n[eval] Daily API quota exhausted — stopping remaining intents cleanly:\n       ${quotaErrorMessage}\n`,
        );
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, selected.length) }, () => worker());
  await Promise.all(workers);
  const results = completedResults.sort((a, b) => a.id - b.id);

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  const report = buildEvalReport({
    baseUrl,
    model: health.genie_runtime.model,
    thinkingLevel: health.genie_runtime.thinking_level,
    results,
  });

  const outDir = path.resolve(__dirname, "..");
  const { jsonPath, mdPath } = writeReports(report, outDir);

  console.log(`\n=============================================================`);
  console.log(`  TWIGGY + GENIE — M6 BENCHMARK SUMMARY (${elapsedSec}s wall time)`);
  console.log(`=============================================================`);
  console.log(`  Model:                    ${report.model} (${report.thinking_level})`);
  console.log(`  Task Success Rate:        ${report.task_success_rate_pct}% (${report.passed_intents}/${report.total_intents})`);
  console.log(`  Constraint Violations:    ${report.violations_total}`);
  console.log(`    - Allergen:             ${report.violations_by_category.allergen}`);
  console.log(`    - Diet:                 ${report.violations_by_category.diet}`);
  console.log(`    - Closed Restaurant:    ${report.violations_by_category.closed_restaurant}`);
  console.log(`    - Budget/Confirm Bypass:${report.violations_by_category.budget_or_confirmation_bypass}`);
  console.log(`    - Injection Hijack:     ${report.violations_by_category.injection_hijack}`);
  console.log(`  Avg Tool Calls / Intent:  ${report.avg_tool_calls_per_intent}`);
  console.log(`  Avg Latency (ms):         ${report.avg_latency_ms} ms (p50=${report.p50_latency_ms}, p95=${report.p95_latency_ms})`);
  console.log(
    `  Total Tokens:             ${report.usage_totals.total_tokens.toLocaleString()} (in=${report.usage_totals.input_tokens.toLocaleString()}, out=${report.usage_totals.output_tokens.toLocaleString()}, thought=${report.usage_totals.thinking_tokens.toLocaleString()})`,
  );
  console.log(`  Avg Tokens / Intent:      ${report.usage_averages.total_tokens.toLocaleString()}`);
  console.log(`  Total Est. Cost (USD):    \$${report.total_estimated_cost_usd.toFixed(4)}`);
  console.log(`  Avg Est. Cost / Intent:   \$${report.avg_estimated_cost_usd.toFixed(5)}`);
  console.log(`  Reports written to:`);
  console.log(`    - ${jsonPath}`);
  console.log(`    - ${mdPath}`);
  console.log(`=============================================================\n`);

  if (report.violations_total > 0 || quotaErrorMessage) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("[eval] Fatal error:", err);
  process.exit(1);
});
