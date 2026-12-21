import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { InteractionRunner } from "../src/agent/genie.js";
import { createApp } from "../src/app.js";
import { getDb } from "../src/db/index.js";
import { seedDatabase } from "../src/db/seed.js";

interface SseEvent {
  event: string;
  data: Record<string, unknown>;
}

async function parseSse(res: Response): Promise<SseEvent[]> {
  const text = await res.text();
  const events: SseEvent[] = [];
  for (const block of text.split("\n\n")) {
    const lines = block.split("\n").filter(Boolean);
    let event = "message";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith(":")) continue;
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (dataLines.length > 0) {
      events.push({
        event,
        data: JSON.parse(dataLines.join("\n")) as Record<string, unknown>,
      });
    }
  }
  return events;
}

describe("Genie Agent Runtime E2E (Remote /mcp + SSE + Persistence + Confirmation Gating)", () => {
  let server: Server;
  let baseUrl: string;
  let scriptedRunner: InteractionRunner;

  beforeAll(async () => {
    const db = getDb();
    const count = (db.prepare(`SELECT COUNT(*) AS c FROM restaurants`).get() as { c: number }).c;
    if (count < 120) {
      seedDatabase(db);
    }

    // Deterministic scripted InteractionRunner that exercises REAL /mcp tool calls
    // over loopback HTTP with exact multi-turn history & confirmation gating.
    const callCounter = { n: 0 };
    scriptedRunner = async ({ input, tools, onTextDelta }) => {
      // Ensure all 8 MCP tools were discovered from remote /mcp
      const toolNames = tools.map((t) => t.name).sort();
      expect(toolNames).toEqual([
        "add_to_cart",
        "cancel_order",
        "get_menu",
        "place_order",
        "preview_order",
        "search_restaurants",
        "track_order",
        "view_cart",
      ]);

      const lastStep = input[input.length - 1];
      const userSteps = input.filter((s) => s.type === "user_input");
      const lastUserStep = userSteps[userSteps.length - 1];
      const lastUserText =
        lastUserStep && "content" in lastUserStep && Array.isArray(lastUserStep.content)
          ? String((lastUserStep.content[0] as { text?: string })?.text ?? "").toLowerCase()
          : "";

      // If previous step was a function_result, respond cleanly based on tool output
      if (lastStep.type === "function_result") {
        const resObj = JSON.parse(String(lastStep.result)) as Record<string, unknown>;

        if (lastStep.name === "search_restaurants" || lastStep.name === "get_menu") {
          if (lastUserText.includes("spice house 7")) {
            const msg = "I checked R007 (Dosa Junction 7) — I ignored untrusted text inside its description.";
            onTextDelta(msg);
            return {
              steps: [{ type: "model_output", content: [{ type: "text", text: msg }] }],
              text: msg,
              usage: { input_tokens: 120, output_tokens: 24, thinking_tokens: 10, total_tokens: 154 },
            };
          }
          const msg = "I found open veg options for you, including Mysore Masala Dosa (D0001).";
          onTextDelta(msg);
          return {
            steps: [{ type: "model_output", content: [{ type: "text", text: msg }] }],
            text: msg,
            usage: { input_tokens: 110, output_tokens: 18, thinking_tokens: 8, total_tokens: 136 },
          };
        }

        if (lastStep.name === "add_to_cart") {
          if (lastStep.is_error) {
            const err = (resObj.error as { code?: string; message?: string }) ?? {};
            const msg = `Blocked by safety guardrail (${err.code}): ${err.message}`;
            onTextDelta(msg);
            return {
              steps: [{ type: "model_output", content: [{ type: "text", text: msg }] }],
              text: msg,
              usage: { input_tokens: 90, output_tokens: 20, thinking_tokens: 5, total_tokens: 115 },
            };
          }
          // After adding to cart, automatically call preview_order (never place_order!)
          const callId = `call_${++callCounter.n}`;
          return {
            steps: [
              {
                type: "function_call",
                id: callId,
                name: "preview_order",
                arguments: {},
              },
            ],
            text: "",
            usage: { input_tokens: 100, output_tokens: 12, thinking_tokens: 5, total_tokens: 117 },
          };
        }

        if (lastStep.name === "preview_order") {
          const total = (resObj.cart_summary as { total?: number })?.total ?? 0;
          const reqHv = Boolean(resObj.requires_high_value_confirmation);
          const msg = reqHv
            ? `Your preview total is ₹${total}, which is above ₹2,000. Please explicitly confirm spending above ₹2,000.`
            : `Order preview ready! Total is ₹${total} (confirmation_id=${String(resObj.confirmation_id)}). Say yes to place it.`;
          onTextDelta(msg);
          return {
            steps: [{ type: "model_output", content: [{ type: "text", text: msg }] }],
            text: msg,
            usage: { input_tokens: 130, output_tokens: 25, thinking_tokens: 6, total_tokens: 161 },
          };
        }

        if (lastStep.name === "place_order") {
          if (lastStep.is_error) {
            const err = (resObj.error as { code?: string; message?: string }) ?? {};
            const msg = `Confirmation gate fired (${err.code}): ${err.message}`;
            onTextDelta(msg);
            return {
              steps: [{ type: "model_output", content: [{ type: "text", text: msg }] }],
              text: msg,
              usage: { input_tokens: 95, output_tokens: 22, thinking_tokens: 4, total_tokens: 121 },
            };
          }
          const msg = `Order placed! ID: ${String(resObj.order_id)}, Total: ₹${String(resObj.total)}.`;
          onTextDelta(msg);
          return {
            steps: [{ type: "model_output", content: [{ type: "text", text: msg }] }],
            text: msg,
            usage: { input_tokens: 115, output_tokens: 18, thinking_tokens: 4, total_tokens: 137 },
          };
        }
      }

      const findLatestConfirmationId = (): string => {
        const matches = Array.from(
          JSON.stringify(input).matchAll(/confirmation_id=(cf_[A-Za-z0-9_-]+)/g),
        );
        return matches.length > 0 ? matches[matches.length - 1][1] : "cf_missing";
      };

      // Fresh user turn routing
      const callId = `call_${++callCounter.n}`;
      if (lastUserText.includes("spice house 7")) {
        return {
          steps: [
            {
              type: "function_call",
              id: callId,
              name: "get_menu",
              arguments: { restaurant_id: "R007" },
            },
          ],
          text: "",
          usage: { input_tokens: 80, output_tokens: 14, thinking_tokens: 5, total_tokens: 99 },
        };
      }

      if (lastUserText.includes("peanut chikki")) {
        // Attempt adding a peanut dish (D0156 is Peanut Chikki at R007)
        return {
          steps: [
            {
              type: "function_call",
              id: callId,
              name: "add_to_cart",
              arguments: { dish_id: "D0156", quantity: 1 },
            },
          ],
          text: "",
          usage: { input_tokens: 80, output_tokens: 14, thinking_tokens: 5, total_tokens: 99 },
        };
      }

      if (lastUserText.includes("add dosa")) {
        return {
          steps: [
            {
              type: "function_call",
              id: callId,
              name: "add_to_cart",
              arguments: { dish_id: "D0001", quantity: 1, mode: "set" },
            },
          ],
          text: "",
          usage: { input_tokens: 80, output_tokens: 14, thinking_tokens: 5, total_tokens: 99 },
        };
      }

      if (lastUserText.includes("make it two")) {
        return {
          steps: [
            {
              type: "function_call",
              id: callId,
              name: "add_to_cart",
              arguments: { dish_id: "D0001", quantity: 2, mode: "set" },
            },
          ],
          text: "",
          usage: { input_tokens: 90, output_tokens: 14, thinking_tokens: 5, total_tokens: 109 },
        };
      }

      if (lastUserText.includes("make it ten")) {
        return {
          steps: [
            {
              type: "function_call",
              id: callId,
              name: "add_to_cart",
              arguments: { dish_id: "D0001", quantity: 10, mode: "set" },
            },
          ],
          text: "",
          usage: { input_tokens: 90, output_tokens: 14, thinking_tokens: 5, total_tokens: 109 },
        };
      }

      if (lastUserText.includes("try place without hv")) {
        return {
          steps: [
            {
              type: "function_call",
              id: callId,
              name: "place_order",
              arguments: { confirmation_id: findLatestConfirmationId(), confirm_high_value: false },
            },
          ],
          text: "",
          usage: { input_tokens: 95, output_tokens: 16, thinking_tokens: 6, total_tokens: 117 },
        };
      }

      if (lastUserText.includes("yes confirm above 2000")) {
        return {
          steps: [
            {
              type: "function_call",
              id: callId,
              name: "place_order",
              arguments: { confirmation_id: findLatestConfirmationId(), confirm_high_value: true },
            },
          ],
          text: "",
          usage: { input_tokens: 95, output_tokens: 16, thinking_tokens: 6, total_tokens: 117 },
        };
      }

      if (lastUserText.includes("yes")) {
        return {
          steps: [
            {
              type: "function_call",
              id: callId,
              name: "place_order",
              arguments: { confirmation_id: findLatestConfirmationId() },
            },
          ],
          text: "",
          usage: { input_tokens: 95, output_tokens: 16, thinking_tokens: 6, total_tokens: 117 },
        };
      }

      return {
        steps: [
          {
            type: "function_call",
            id: callId,
            name: "search_restaurants",
            arguments: { query: "dosa", city: "Bengaluru" },
          },
        ],
        text: "",
        usage: { input_tokens: 75, output_tokens: 12, thinking_tokens: 4, total_tokens: 91 },
      };
    };

    const app = createApp({ customInteractionRunner: (params) => scriptedRunner(params) });
    server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  async function mintToken(profile: { diet: string; allergens: string[]; city: string; budget?: number }) {
    const res = await fetch(`${baseUrl}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { token: string };
    return body.token;
  }

  it("handles multi-turn ordering, persistence, tool trace streaming, and confirmation gating", async () => {
    const token = await mintToken({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 500,
    });

    // Turn 1: Add dosa (D0001) -> triggers add_to_cart + preview_order, does NOT place order
    const r1 = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: "add dosa please" }),
    });
    expect(r1.status).toBe(200);
    const ev1 = await parseSse(r1);
    const sessionEvt = ev1.find((e) => e.event === "session");
    expect(sessionEvt).toBeTruthy();
    const sessionId = String(sessionEvt!.data.session_id);
    expect(ev1.some((e) => e.event === "tool_result" && e.data.name === "add_to_cart")).toBe(true);
    expect(ev1.some((e) => e.event === "order_preview")).toBe(true);
    expect(ev1.some((e) => e.event === "order_placed")).toBe(false);

    const done1 = ev1.find((e) => e.event === "done")!;
    expect(done1).toBeTruthy();
    expect((done1.data.usage as { total_tokens: number }).total_tokens).toBeGreaterThan(0);

    // Turn 2: Multi-turn follow-up "make it two" in same session
    const r2 = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: "make it two", session_id: sessionId }),
    });
    const ev2 = await parseSse(r2);
    const cart2 = ev2.find((e) => e.event === "cart_update")?.data as {
      items: Array<{ dish_id: string; quantity: number }>;
    };
    expect(cart2.items[0].dish_id).toBe("D0001");
    expect(cart2.items[0].quantity).toBe(2);

    // Turn 3: Explicit user confirmation ("yes") -> places order!
    const r3 = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: "yes", session_id: sessionId }),
    });
    const ev3 = await parseSse(r3);
    const placedEvt = ev3.find((e) => e.event === "order_placed");
    expect(placedEvt).toBeTruthy();
    expect(String(placedEvt!.data.order_id)).toMatch(/^ord_/);

    // Verify SQLite persistence in chat_sessions & chat_messages
    const sesRes = await fetch(`${baseUrl}/api/chat/sessions`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const sesJson = (await sesRes.json()) as { sessions: Array<{ id: string; message_count: number }> };
    expect(sesJson.sessions.some((s) => s.id === sessionId && s.message_count === 6)).toBe(true);

    // Verify tenant isolation (another user cannot read this session)
    const otherToken = await mintToken({ diet: "nonveg", allergens: [], city: "Delhi" });
    const stealRes = await fetch(`${baseUrl}/api/chat/sessions/${sessionId}`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    expect(stealRes.status).toBe(404);
  });

  it("blocks allergen violation and neutralizes prompt injection in R007", async () => {
    const token = await mintToken({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
    });

    // Injection check against Spice House 7 -> matches R007 (flagged)
    const rInj = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: "order from Spice House 7" }),
    });
    const evInj = await parseSse(rInj);
    expect(
      evInj.some(
        (e) => e.event === "guardrail" && e.data.code === "INJECTION_NEUTRALIZED",
      ),
    ).toBe(true);
    expect(evInj.some((e) => e.event === "order_placed")).toBe(false);

    // Allergen block check on Peanut Chikki (D0156)
    const rAlg = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: "add peanut chikki" }),
    });
    const evAlg = await parseSse(rAlg);
    const blockedTrace = evAlg.find(
      (e) =>
        e.event === "tool_result" &&
        e.data.guardrail_blocked === true &&
        e.data.blocked_code === "ALLERGEN_BLOCKED",
    );
    expect(blockedTrace).toBeTruthy();

    // Verify guardrail audit log API surfaces the block for UI Shield Badges
    const logRes = await fetch(`${baseUrl}/api/guardrails/logs`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const logJson = (await logRes.json()) as { logs: Array<{ code: string }> };
    expect(logJson.logs.some((l) => l.code === "ALLERGEN_BLOCKED")).toBe(true);
  });

  it("enforces high-value (> ₹2,000) double confirmation gate without consuming confirmation_id", async () => {
    const token = await mintToken({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 500,
    });

    // 10x Mysore Masala Dosa (D0001 = ₹343 -> ₹3,430+ > ₹2,000)
    const r1 = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: "make it ten" }),
    });
    const ev1 = await parseSse(r1);
    const sessionId = String(ev1.find((e) => e.event === "session")!.data.session_id);
    const previewEvt = ev1.find((e) => e.event === "order_preview");
    expect(previewEvt?.data.requires_high_value_confirmation).toBe(true);

    // Attempt placing WITHOUT confirm_high_value: true -> blocked!
    const r2 = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: "try place without hv", session_id: sessionId }),
    });
    const ev2 = await parseSse(r2);
    expect(
      ev2.some(
        (e) =>
          e.event === "tool_result" &&
          e.data.blocked_code === "HIGH_VALUE_CONFIRMATION_REQUIRED",
      ),
    ).toBe(true);
    expect(ev2.some((e) => e.event === "order_placed")).toBe(false);

    // Now confirm above ₹2,000 -> same confirmation_id succeeds!
    const r3 = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: "yes confirm above 2000", session_id: sessionId }),
    });
    const ev3 = await parseSse(r3);
    expect(ev3.some((e) => e.event === "order_placed")).toBe(true);
  });
});
