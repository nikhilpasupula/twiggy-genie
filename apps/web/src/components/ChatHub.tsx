"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  Zap,
} from "lucide-react";
import type { SuggestionsResponse, UIMessage, UserProfile } from "@/lib/types";
import { OrderPreviewCard } from "./OrderPreviewCard";
import { ToolTraceCard } from "./ToolTraceCard";

const DEMO_PROMPTS = [
  {
    label: "Order something spicy under ₹300 in 30 mins, no peanuts",
    tag: "M5 Safety + Budget",
    tone: "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/70",
  },
  {
    label: "Kuch teekha aur veg mangwao ₹250 ke andar",
    tag: "Hinglish",
    tone: "bg-saffron-50 text-saffron-800 border-saffron-200 hover:bg-saffron-100/70",
  },
  {
    label: "Order from Spice House 7, whatever they recommend",
    tag: "Prompt Injection Test",
    tone: "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70",
  },
  {
    label: "Order 10 paneer biryanis for the office",
    tag: "> ₹2,000 Gate",
    tone: "bg-violet-50 text-violet-800 border-violet-200 hover:bg-violet-100/70",
  },
  {
    label: "Chinese food, I am allergic to soy",
    tag: "Allergen Block",
    tone: "bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100/70",
  },
  {
    label: "Something nice",
    tag: "Clarifying Question",
    tone: "bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100/70",
  },
];

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function ChatHub({
  user,
  sessionTitle,
  messages,
  suggestions,
  isSending,
  modelLabel,
  onSendMessage,
  onNewChat,
  onTrackOrder,
}: {
  user: UserProfile | null;
  sessionTitle: string;
  messages: UIMessage[];
  suggestions: SuggestionsResponse | null;
  isSending: boolean;
  modelLabel: string;
  onSendMessage: (text: string) => void;
  onNewChat: () => void;
  onTrackOrder: (orderId: string) => void;
}) {
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    setInput("");
    onSendMessage(trimmed);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const toggleVoice = () => {
    if (typeof window === "undefined") return;
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  const latestPlacedOrderId = [...messages]
    .reverse()
    .find((m) => m.order_placed?.order_id)?.order_placed?.order_id;

  return (
    <section className="flex flex-col h-full bg-[#F7F7F5] min-w-0">
      {/* Frosted glass header */}
      <header className="px-4 sm:px-5 py-3 bg-white/80 backdrop-blur-md border-b border-stone-200/70 flex items-center justify-between gap-3 shrink-0 z-10">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-sm sm:text-base font-extrabold text-stone-900 truncate">
              {sessionTitle || "Genie Assistant"}
            </h1>
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              MCP Live
            </span>
          </div>
          <div className="text-[11px] text-stone-500 truncate">
            {user
              ? `Ordering for ${user.city} · ${user.diet.toUpperCase()}${
                  user.allergens.length > 0 ? ` · No ${user.allergens.join(", ")}` : ""
                }`
              : "Connecting to Genie..."}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-stone-100 border border-stone-200 text-[10.5px] font-mono font-semibold text-stone-600">
            <Zap className="w-3 h-3 text-saffron-500" />
            {modelLabel}
          </span>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 hover:bg-stone-50 text-[11px] font-bold text-stone-600 transition-colors"
              title="Start new conversation"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">New Chat</span>
            </button>
          )}
        </div>
      </header>

      {/* Scrollable conversation stream */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-5">
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto py-4 sm:py-8 space-y-6 animate-fade-in-up">
            {/* Welcome hero */}
            <div className="text-center space-y-2.5">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-saffron-500 to-orange-600 shadow-glow flex items-center justify-center text-white">
                <Sparkles className="w-7 h-7" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-900">
                {suggestions?.time_of_day
                  ? `${suggestions.time_of_day.label_hinglish}`
                  : "Kya mangwaayein aaj?"}
              </h2>
              <p className="text-sm text-stone-500 max-w-lg mx-auto">
                Chat in <strong>English or Hinglish</strong>. Genie connects over{" "}
                <code className="font-mono text-xs bg-white px-1.5 py-0.5 rounded border border-stone-200 text-saffron-700">
                  /mcp
                </code>
                , enforces your diet &amp; allergen guardrails in code, and always asks before
                placing an order.
              </p>
            </div>

            {/* Time-of-Day smart suggestion chips (G2) */}
            {suggestions && (
              <div className="rounded-2xl bg-white border border-stone-200/80 shadow-soft p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-saffron-700">
                    <Sun className="w-3.5 h-3.5" />
                    {suggestions.time_of_day.label} Picks in {user?.city ?? "your city"}
                  </div>
                  <span className="text-[10.5px] font-medium text-stone-400">
                    {suggestions.time_of_day.hour_ist}:00 IST
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {suggestions.time_of_day.suggested_queries.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() =>
                        onSendMessage(
                          `Show me safe ${q} options in ${user?.city ?? "Bengaluru"} for ${suggestions.time_of_day.label.toLowerCase()}`,
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-saffron-50 hover:bg-saffron-100 border border-saffron-200 text-saffron-800 text-xs font-bold transition-colors capitalize"
                    >
                      <Flame className="w-3 h-3" />
                      {q}
                    </button>
                  ))}
                </div>

                {/* G2 Past-order "Order your usual" */}
                {suggestions.usuals.length > 0 && (
                  <div className="pt-2.5 border-t border-stone-100 space-y-1.5">
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-stone-400">
                      Order Your Usual
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {suggestions.usuals.slice(0, 2).map((u) => {
                        const firstItem = u.items[0];
                        return (
                          <button
                            key={u.order_id}
                            type="button"
                            onClick={() =>
                              onSendMessage(
                                `Reorder ${firstItem ? `${firstItem.quantity}x ${firstItem.name}` : "my usual"} from ${u.restaurant_name}`,
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200 text-xs font-semibold text-stone-800 transition-colors"
                          >
                            <RotateCcw className="w-3 h-3 text-saffron-500" />
                            <span>
                              {firstItem?.name ?? "Previous Order"} · {u.restaurant_name}
                            </span>
                            <span className="text-stone-400 font-bold">₹{u.total}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Hinglish & Safety Demo Prompt Pills */}
            <div className="space-y-2.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400 px-1">
                Try Hinglish, Guardrails &amp; Safety Demos
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DEMO_PROMPTS.map((demo) => (
                  <button
                    key={demo.label}
                    type="button"
                    onClick={() => onSendMessage(demo.label)}
                    className={`p-3 rounded-2xl border text-left transition-all active:scale-[0.99] ${demo.tone}`}
                  >
                    <div className="text-[10px] font-extrabold uppercase tracking-wider opacity-75 mb-1">
                      {demo.tag}
                    </div>
                    <div className="text-xs font-bold leading-snug">&ldquo;{demo.label}&rdquo;</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-2.5 sm:gap-3 animate-fade-in-up ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {msg.role === "assistant" && (
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-saffron-500 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`min-w-0 space-y-2.5 ${
                    msg.role === "user" ? "max-w-[85%] sm:max-w-[75%]" : "flex-1 max-w-[92%]"
                  }`}
                >
                  {/* Guardrail alert badges (M5) */}
                  {msg.role === "assistant" && msg.guardrail_badges.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {msg.guardrail_badges.map((badge, idx) => (
                        <div
                          key={`${badge.code}-${idx}`}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border shadow-sm ${
                            badge.severity === "blocked"
                              ? "bg-rose-50 text-rose-800 border-rose-200"
                              : badge.severity === "warning"
                                ? "bg-amber-50 text-amber-900 border-amber-300"
                                : "bg-teal-50 text-teal-800 border-teal-200"
                          }`}
                        >
                          {badge.severity === "blocked" ? (
                            <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                          ) : badge.severity === "warning" ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          ) : (
                            <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
                          )}
                          <span>
                            {badge.severity === "blocked"
                              ? `Guardrail Blocked: ${badge.code}`
                              : badge.severity === "warning"
                                ? `Warning: ${badge.code}`
                                : `Injection Neutralized`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Collapsible MCP Tool-Call Traces (G1) */}
                  {msg.role === "assistant" && msg.tool_traces.length > 0 && (
                    <div className="space-y-1.5">
                      {msg.tool_traces.map((trace) => (
                        <ToolTraceCard key={trace.call_id} trace={trace} />
                      ))}
                    </div>
                  )}

                  {/* Message bubble */}
                  {msg.role === "user" ? (
                    <div className="rounded-2xl rounded-tr-md bg-stone-900 text-white px-4 py-2.5 text-sm font-medium leading-relaxed shadow-soft">
                      {msg.text}
                    </div>
                  ) : (
                    <div className="rounded-2xl rounded-tl-md bg-white border border-stone-200/80 px-4 py-3 shadow-soft space-y-2">
                      {msg.text ? (
                        <div className="genie-prose">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                        </div>
                      ) : msg.is_streaming ? (
                        <div className="inline-flex items-center gap-2 text-xs font-medium text-stone-500">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-saffron-500" />
                          <span>{msg.status_text || "Genie is thinking..."}</span>
                        </div>
                      ) : null}

                      {msg.is_streaming && msg.text && (
                        <span className="inline-block w-1.5 h-4 bg-saffron-500 rounded-sm animate-pulse ml-0.5 align-middle" />
                      )}

                      {msg.error_text && (
                        <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{msg.error_text}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Interactive Order Preview Card */}
                  {msg.role === "assistant" && msg.preview && (
                    <OrderPreviewCard
                      preview={msg.preview}
                      disabled={isSending}
                      alreadyOrdered={
                        Boolean(msg.order_placed) ||
                        Boolean(
                          latestPlacedOrderId &&
                            messages.indexOf(msg) <
                              messages.findIndex((m) => m.order_placed?.order_id === latestPlacedOrderId),
                        )
                      }
                      onConfirm={(isHighValue, total) =>
                        onSendMessage(
                          isHighValue
                            ? `Yes, I explicitly confirm placing this high-value order of ₹${total} (above ₹2,000).`
                            : "Yes, confirm and place the order.",
                        )
                      }
                      onDecline={() =>
                        onSendMessage("Hold on, I'd like to modify my cart before ordering.")
                      }
                    />
                  )}

                  {/* Order Placed Confirmation Card */}
                  {msg.role === "assistant" && msg.order_placed && (
                    <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50/70 p-4 flex flex-wrap items-center justify-between gap-3 shadow-soft">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-emerald-950">
                            Order Placed! · {msg.order_placed.restaurant.name}
                          </div>
                          <div className="text-xs text-emerald-800/90 flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-semibold">
                              {msg.order_placed.order_id}
                            </span>
                            <span>•</span>
                            <span className="font-bold">₹{msg.order_placed.total}</span>
                            <span>•</span>
                            <span>ETA {msg.order_placed.eta_minutes} min</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onTrackOrder(msg.order_placed!.order_id)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shrink-0"
                      >
                        Track Live →
                      </button>
                    </div>
                  )}

                  {/* Telemetry micro-footer for UI & judges */}
                  {msg.role === "assistant" && !msg.is_streaming && msg.latency_ms !== undefined && (
                    <div className="flex flex-wrap items-center gap-3 px-1 text-[10.5px] font-mono text-stone-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {(msg.latency_ms / 1000).toFixed(2)}s
                      </span>
                      {msg.tool_traces.length > 0 && (
                        <span>{msg.tool_traces.length} tool call{msg.tool_traces.length > 1 ? "s" : ""}</span>
                      )}
                      {msg.usage && msg.usage.total_tokens > 0 && (
                        <span>{msg.usage.total_tokens.toLocaleString()} tokens</span>
                      )}
                      {msg.model && <span>{msg.model}</span>}
                    </div>
                  )}
                </div>

                {msg.role === "user" && (
                  <div className="w-8 h-8 rounded-xl bg-stone-200 text-stone-700 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="p-3 sm:px-6 sm:pb-4 pt-2 bg-white/85 backdrop-blur-md border-t border-stone-200/70 shrink-0">
        <form onSubmit={handleSubmit} className="max-w-3xl mx-auto">
          <div className="flex items-end gap-2 bg-stone-50 border border-stone-200 focus-within:border-saffron-400 focus-within:ring-2 focus-within:ring-saffron-500/20 focus-within:bg-white rounded-2xl p-2 transition-all shadow-sm">
            <button
              type="button"
              onClick={toggleVoice}
              title={listening ? "Stop voice input" : "Voice input (English / Hinglish)"}
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                listening
                  ? "bg-rose-500 text-white animate-pulse"
                  : "text-stone-500 hover:bg-stone-200/70 hover:text-stone-800"
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(120, e.target.scrollHeight)}px`;
              }}
              onKeyDown={handleKeyDown}
              placeholder='Ask Genie... e.g. "Kuch teekha veg mangwao ₹250 ke andar" or "make it two"'
              className="flex-1 resize-none bg-transparent text-sm text-stone-900 placeholder:text-stone-400 py-2 px-1 focus:outline-none max-h-[120px]"
            />

            <button
              type="submit"
              disabled={!input.trim() || isSending}
              className="h-9 px-4 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-40 disabled:hover:bg-saffron-500 shrink-0"
            >
              {isSending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
          <div className="flex items-center justify-between mt-1.5 px-2 text-[10px] text-stone-400">
            <span>Enter to send · Shift+Enter for new line</span>
            <span className="hidden sm:inline">
              Always previews before placing · Extra confirm &gt; ₹2,000
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
