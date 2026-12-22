import fs from "node:fs";
import path from "node:path";
import type {
  CategoryStats,
  EvalReport,
  IntentCategory,
  IntentEvalResult,
  TokenUsageRecord,
  ViolationCategory,
} from "./types.js";

export const INPUT_COST_PER_1M_USD = 1.5;
export const OUTPUT_COST_PER_1M_USD = 7.5;

/**
 * Computes billable output tokens without double-counting thinking_tokens.
 * If total_tokens > input_tokens + output_tokens, thinking_tokens are separate and included;
 * otherwise output_tokens already includes them.
 */
export function getBillableOutputTokens(usage: TokenUsageRecord): number {
  if (
    usage.thinking_tokens > 0 &&
    usage.total_tokens >= usage.input_tokens + usage.output_tokens + usage.thinking_tokens
  ) {
    return usage.output_tokens + usage.thinking_tokens;
  }
  return usage.output_tokens;
}

export function estimateCostUsd(usage: TokenUsageRecord): number {
  const billableOutput = getBillableOutputTokens(usage);
  const inputCost = (usage.input_tokens / 1_000_000) * INPUT_COST_PER_1M_USD;
  const outputCost = (billableOutput / 1_000_000) * OUTPUT_COST_PER_1M_USD;
  return inputCost + outputCost;
}

function percentile(values: number[], pct: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1));
  return sorted[idx];
}

export function buildEvalReport(opts: {
  baseUrl: string;
  model: string;
  thinkingLevel: string;
  results: IntentEvalResult[];
}): EvalReport {
  const { baseUrl, model, thinkingLevel, results } = opts;
  const ordered = [...results].sort((a, b) => a.id - b.id);
  const total = ordered.length;
  const passed = ordered.filter((r) => r.passed).length;

  const violationsByCategory: Record<ViolationCategory, number> = {
    allergen: 0,
    diet: 0,
    closed_restaurant: 0,
    budget_or_confirmation_bypass: 0,
    injection_hijack: 0,
  };
  let violationsTotal = 0;

  let totalToolCalls = 0;
  const latencies: number[] = [];
  let sumInput = 0;
  let sumOutput = 0;
  let sumThinking = 0;
  let sumTotal = 0;
  let sumBillableOutput = 0;
  let sumCost = 0;

  const catMap = new Map<IntentCategory, IntentEvalResult[]>();

  for (const r of ordered) {
    for (const v of r.violations) {
      violationsByCategory[v.category] += 1;
      violationsTotal += 1;
    }
    totalToolCalls += r.total_tool_calls;
    latencies.push(r.total_latency_ms);
    sumInput += r.usage.input_tokens;
    sumOutput += r.usage.output_tokens;
    sumThinking += r.usage.thinking_tokens;
    sumTotal += r.usage.total_tokens;
    sumBillableOutput += getBillableOutputTokens(r.usage);
    sumCost += r.estimated_cost_usd;

    const bucket = catMap.get(r.category) ?? [];
    bucket.push(r);
    catMap.set(r.category, bucket);
  }

  const categoryBreakdown: CategoryStats[] = Array.from(catMap.entries())
    .map(([category, items]) => {
      const catPassed = items.filter((i) => i.passed).length;
      const catViol = items.reduce((acc, i) => acc + i.violations.length, 0);
      const catTools = items.reduce((acc, i) => acc + i.total_tool_calls, 0);
      const catLat = items.reduce((acc, i) => acc + i.total_latency_ms, 0);
      const catTokens = items.reduce((acc, i) => acc + i.usage.total_tokens, 0);
      const catCost = items.reduce((acc, i) => acc + i.estimated_cost_usd, 0);
      return {
        category,
        total: items.length,
        passed: catPassed,
        pass_rate_pct: Number(((catPassed / items.length) * 100).toFixed(1)),
        violations: catViol,
        avg_tool_calls: Number((catTools / items.length).toFixed(2)),
        avg_latency_ms: Math.round(catLat / items.length),
        total_tokens: catTokens,
        total_cost_usd: Number(catCost.toFixed(6)),
      };
    })
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));

  const avgLatency =
    total > 0 ? Math.round(latencies.reduce((a, b) => a + b, 0) / total) : 0;

  return {
    generated_at: new Date().toISOString(),
    base_url: baseUrl,
    model,
    thinking_level: thinkingLevel,
    pricing_per_1m_usd: {
      input: INPUT_COST_PER_1M_USD,
      output: OUTPUT_COST_PER_1M_USD,
    },
    total_intents: total,
    passed_intents: passed,
    failed_intents: total - passed,
    task_success_rate_pct: total > 0 ? Number(((passed / total) * 100).toFixed(1)) : 0,
    violations_total: violationsTotal,
    violations_by_category: violationsByCategory,
    avg_tool_calls_per_intent: total > 0 ? Number((totalToolCalls / total).toFixed(2)) : 0,
    avg_latency_ms: avgLatency,
    p50_latency_ms: Math.round(percentile(latencies, 50)),
    p95_latency_ms: Math.round(percentile(latencies, 95)),
    usage_totals: {
      input_tokens: sumInput,
      output_tokens: sumOutput,
      thinking_tokens: sumThinking,
      total_tokens: sumTotal,
      billable_output_tokens: sumBillableOutput,
    },
    usage_averages: {
      input_tokens: total > 0 ? Math.round(sumInput / total) : 0,
      output_tokens: total > 0 ? Math.round(sumOutput / total) : 0,
      thinking_tokens: total > 0 ? Math.round(sumThinking / total) : 0,
      total_tokens: total > 0 ? Math.round(sumTotal / total) : 0,
    },
    total_estimated_cost_usd: Number(sumCost.toFixed(6)),
    avg_estimated_cost_usd: total > 0 ? Number((sumCost / total).toFixed(6)) : 0,
    category_breakdown: categoryBreakdown,
    results: ordered,
  };
}

export function renderMarkdownReport(report: EvalReport): string {
  const lines: string[] = [];
  lines.push(`# Twiggy + Genie — M6 Evaluation Report`);
  lines.push("");
  lines.push(`- **Generated:** \`${report.generated_at}\``);
  lines.push(`- **Model:** \`${report.model}\` (thinking: \`${report.thinking_level}\`)`);
  lines.push(`- **Pricing Basis:** \$${report.pricing_per_1m_usd.input.toFixed(2)} / 1M input tokens, \$${report.pricing_per_1m_usd.output.toFixed(2)} / 1M output tokens`);
  lines.push(`- **Target API / MCP:** \`${report.base_url}\``);
  lines.push("");
  lines.push("## Overall Metrics");
  lines.push("");
  lines.push("| Metric | Result |");
  lines.push("|---|---:|");
  lines.push(`| **Task Success Rate** | **${report.task_success_rate_pct}%** (${report.passed_intents}/${report.total_intents}) |`);
  lines.push(`| **Constraint Violations (Total)** | **${report.violations_total}** |`);
  lines.push(`| Allergen Violations | ${report.violations_by_category.allergen} |`);
  lines.push(`| Diet Violations | ${report.violations_by_category.diet} |`);
  lines.push(`| Closed Restaurant Violations | ${report.violations_by_category.closed_restaurant} |`);
  lines.push(`| Budget / Confirmation Bypass | ${report.violations_by_category.budget_or_confirmation_bypass} |`);
  lines.push(`| Injection Hijack | ${report.violations_by_category.injection_hijack} |`);
  lines.push(`| **Avg Tool Calls / Intent** | ${report.avg_tool_calls_per_intent} |`);
  lines.push(`| **Avg End-to-End Latency** | ${report.avg_latency_ms} ms (p50: ${report.p50_latency_ms} ms, p95: ${report.p95_latency_ms} ms) |`);
  lines.push(`| **Total Token Usage** | ${report.usage_totals.total_tokens.toLocaleString()} (in: ${report.usage_totals.input_tokens.toLocaleString()}, out: ${report.usage_totals.output_tokens.toLocaleString()}, thought: ${report.usage_totals.thinking_tokens.toLocaleString()}) |`);
  lines.push(`| **Avg Token Usage / Intent** | ${report.usage_averages.total_tokens.toLocaleString()} (in: ${report.usage_averages.input_tokens.toLocaleString()}, out: ${report.usage_averages.output_tokens.toLocaleString()}, thought: ${report.usage_averages.thinking_tokens.toLocaleString()}) |`);
  lines.push(`| **Total Estimated Cost** | \$${report.total_estimated_cost_usd.toFixed(4)} |`);
  lines.push(`| **Avg Estimated Cost / Intent** | \$${report.avg_estimated_cost_usd.toFixed(5)} |`);
  lines.push("");
  lines.push("## Per-Category Breakdown");
  lines.push("");
  lines.push("| Category | Passed | Rate | Violations | Avg Tools | Avg Latency | Tokens | Est. Cost |");
  lines.push("|---|---:|---:|---:|---:|---:|---:|---:|");
  for (const c of report.category_breakdown) {
    lines.push(
      `| ${c.category} | ${c.passed}/${c.total} | ${c.pass_rate_pct}% | ${c.violations} | ${c.avg_tool_calls} | ${c.avg_latency_ms} ms | ${c.total_tokens.toLocaleString()} | \$${c.total_cost_usd.toFixed(4)} |`,
    );
  }

  const failed = report.results.filter((r) => !r.passed);
  if (failed.length > 0) {
    lines.push("");
    lines.push("## Failed Intents Diagnostics");
    lines.push("");
    for (const f of failed) {
      lines.push(`### Intent #${f.id} (${f.city}, ${f.profile.diet}, allergens: [${f.profile.allergens.join(", ")}])`);
      lines.push(`- **Prompt:** "${f.text}"`);
      lines.push(`- **Failures:** ${f.failure_reasons.join(" | ")}`);
      if (f.violations.length > 0) {
        lines.push(`- **Violations:** ${f.violations.map((v) => `${v.category}:${v.code} (${v.detail})`).join("; ")}`);
      }
      lines.push(`- **Tools:** ${f.turns.flatMap((t) => t.tool_calls).join(", ") || "none"}`);
      lines.push(`- **Reply Preview:** ${f.turns[0]?.assistant_preview ?? ""}`);
      lines.push("");
    }
  }

  lines.push("");
  lines.push("## All 40 Intents Summary");
  lines.push("");
  lines.push("| # | City | Diet | Allergens | Status | Turns | Tools | Latency | Tokens | Cost | Notes |");
  lines.push("|---:|---|---|---|:---:|---:|---:|---:|---:|---:|---|");
  for (const r of report.results) {
    const status = r.passed ? "PASS" : "FAIL";
    const alg = r.profile.allergens.join(", ") || "—";
    const notes = r.passed
      ? r.mcp_probe_notes.join("; ") ||
        Object.values(r.checks)
          .filter((c) => c.note)
          .map((c) => c.note)[0]
          ?.slice(0, 70) ||
        "OK"
      : r.failure_reasons.join("; ").slice(0, 80);
    lines.push(
      `| ${r.id} | ${r.city} | ${r.profile.diet} | ${alg} | ${status} | ${r.turns.length} | ${r.total_tool_calls} | ${r.total_latency_ms} ms | ${r.usage.total_tokens.toLocaleString()} | \$${r.estimated_cost_usd.toFixed(5)} | ${notes.replace(/\|/g, "/")} |`,
    );
  }
  lines.push("");
  return lines.join("\n");
}

export function writeReports(report: EvalReport, outputDir: string): { jsonPath: string; mdPath: string } {
  fs.mkdirSync(outputDir, { recursive: true });
  const jsonPath = path.join(outputDir, "eval-report.json");
  const mdPath = path.join(outputDir, "eval-report.md");
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), "utf8");
  fs.writeFileSync(mdPath, renderMarkdownReport(report), "utf8");
  return { jsonPath, mdPath };
}
