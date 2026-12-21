import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { ToolTraceEntry } from "./types.js";

export interface GeminiFunctionDeclaration {
  type: "function";
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

const GUARDRAIL_BLOCK_CODES = new Set([
  "ALLERGEN_BLOCKED",
  "DIET_VIOLATION",
  "RESTAURANT_CLOSED",
  "HIGH_VALUE_CONFIRMATION_REQUIRED",
  "CONFIRMATION_REQUIRED",
  "INVALID_CONFIRMATION",
  "CONFIRMATION_EXPIRED",
  "CONFIRMATION_ALREADY_USED",
  "CART_MODIFIED_AFTER_PREVIEW",
  "ORDER_CANNOT_CANCEL",
  "MULTI_RESTAURANT_CONFLICT",
]);

function extractSecurityFlags(payload: unknown): string[] {
  const flags = new Set<string>();
  const visit = (node: unknown, depth: number) => {
    if (!node || depth > 5 || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (Array.isArray(obj.security_flags)) {
      for (const f of obj.security_flags) {
        if (typeof f === "string" && f.trim()) {
          flags.add(f.trim());
        } else if (f && typeof f === "object" && "rule" in f && typeof (f as { rule?: unknown }).rule === "string") {
          flags.add((f as { rule: string }).rule);
        }
      }
    }
    for (const value of Object.values(obj)) {
      if (typeof value === "object" && value !== null) {
        visit(value, depth + 1);
      }
    }
  };
  visit(payload, 0);
  return Array.from(flags);
}

function sanitizeJsonSchemaForGemini(schema: unknown): Record<string, unknown> {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) {
    return { type: "object", properties: {} };
  }
  const clone: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema as Record<string, unknown>)) {
    // Strip JSON Schema keywords unsupported or noisy in Gemini function declarations
    if (k === "$schema" || k === "additionalProperties") continue;
    if (k === "properties" && v && typeof v === "object" && !Array.isArray(v)) {
      const props: Record<string, unknown> = {};
      for (const [pk, pv] of Object.entries(v as Record<string, unknown>)) {
        props[pk] = sanitizeJsonSchemaForGemini(pv);
      }
      clone.properties = props;
    } else if (k === "items" && v && typeof v === "object") {
      clone.items = sanitizeJsonSchemaForGemini(v);
    } else {
      clone[k] = v;
    }
  }
  if (!clone.type) {
    clone.type = "object";
  }
  return clone;
}

export interface McpToolSession {
  tools: GeminiFunctionDeclaration[];
  callTool: (
    callId: string,
    name: string,
    args: Record<string, unknown>,
  ) => Promise<{
    trace: ToolTraceEntry;
    rawText: string;
    parsedOutput: unknown;
  }>;
  close: () => Promise<void>;
}

export async function connectUserMcpClient(
  mcpUrl: string,
  bearerToken: string,
): Promise<McpToolSession> {
  const client = new Client({
    name: "twiggy-genie-agent",
    version: "1.0.0",
  });

  const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${bearerToken}`,
      },
    },
  });

  await client.connect(transport);
  const listed = await client.listTools();

  const tools: GeminiFunctionDeclaration[] = listed.tools.map((t) => ({
    type: "function",
    name: t.name,
    description: t.description ?? `MCP tool ${t.name}`,
    parameters: sanitizeJsonSchemaForGemini(t.inputSchema),
  }));

  async function callTool(
    callId: string,
    name: string,
    args: Record<string, unknown>,
  ): Promise<{ trace: ToolTraceEntry; rawText: string; parsedOutput: unknown }> {
    const startedAt = new Date().toISOString();
    const startMs = Date.now();

    let rawText = "";
    let parsedOutput: unknown = null;
    let isError = false;

    try {
      const res = await client.callTool({
        name,
        arguments: args,
      });
      isError = Boolean(res.isError);
      const contentArr = Array.isArray(res.content) ? res.content : [];
      const textParts = contentArr
        .filter((c): c is { type: "text"; text: string } => c && c.type === "text" && typeof c.text === "string")
        .map((c) => c.text);
      rawText = textParts.join("\n");
      try {
        parsedOutput = rawText ? JSON.parse(rawText) : res;
      } catch {
        parsedOutput = { text: rawText };
      }
    } catch (err) {
      isError = true;
      const message = err instanceof Error ? err.message : "MCP tool call failed.";
      parsedOutput = { error: { code: "MCP_TOOL_ERROR", message } };
      rawText = JSON.stringify(parsedOutput);
    }

    const latencyMs = Date.now() - startMs;

    let blockedCode: string | undefined;
    let blockedMessage: string | undefined;
    let guardrailBlocked = false;

    if (isError && parsedOutput && typeof parsedOutput === "object") {
      const errObj = (parsedOutput as { error?: { code?: unknown; message?: unknown } }).error;
      if (errObj && typeof errObj.code === "string") {
        blockedCode = errObj.code;
        blockedMessage = typeof errObj.message === "string" ? errObj.message : undefined;
        guardrailBlocked = GUARDRAIL_BLOCK_CODES.has(errObj.code);
      }
    }

    const securityFlags = extractSecurityFlags(parsedOutput);

    const trace: ToolTraceEntry = {
      call_id: callId,
      name,
      arguments: args,
      output: parsedOutput,
      is_error: isError,
      latency_ms: latencyMs,
      guardrail_blocked: guardrailBlocked,
      ...(blockedCode ? { blocked_code: blockedCode } : {}),
      ...(blockedMessage ? { blocked_message: blockedMessage } : {}),
      security_flags: securityFlags,
      started_at: startedAt,
    };

    return { trace, rawText, parsedOutput };
  }

  async function close(): Promise<void> {
    try {
      await client.close();
    } catch {
      // Ignore transport close errors on teardown
    }
  }

  return { tools, callTool, close };
}
