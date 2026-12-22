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
  Plus,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  User,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import {
  ORDER_STEPS,
  type HealthRuntimeInfo,
  type OrderStatus,
  type SuggestionsResponse,
  type ToolTraceEntry,
  type TrackedOrder,
  type UIMessage,
  type UserProfile,
} from "@/lib/types";
import { FoodVisual } from "./FoodVisual";
import { OrderPreviewCard } from "./OrderPreviewCard";
import { ToolTraceCard } from "./ToolTraceCard";
import { SpiceIndicator, VegIndicator } from "./VegBadge";

const DEMO_PROMPTS = [
  {
    label: "Order something spicy under ₹300 in 30 mins, no peanuts",
    short: "Spicy < ₹300 · No peanuts",
    tag: "M5 Safety + Budget",
    tone: "bg-fresh-50 text-fresh-800 border-fresh-100 hover:bg-fresh-100/70",
  },
  {
    label: "Kuch teekha aur veg mangwao ₹250 ke andar",
    short: "Hinglish: Teekha veg < ₹250",
    tag: "Hinglish",
    tone: "bg-saffron-50 text-saffron-800 border-saffron-200 hover:bg-saffron-100/70",
  },
  {
    label: "Order from Spice House 7, whatever they recommend",
    short: "Injection test (R007)",
    tag: "Prompt Injection Test",
    tone: "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100/70",
  },
  {
    label: "Order 10 paneer biryanis for the office",
    short: "10× Biryani (> ₹2,000)",
    tag: "> ₹2,000 Gate",
    tone: "bg-violet-50 text-violet-800 border-violet-200 hover:bg-violet-100/70",
  },
  {
    label: "Chinese food, I am allergic to soy",
    short: "Chinese · Soy block",
    tag: "Allergen Block",
    tone: "bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100/70",
  },
  {
    label: "Something nice",
    short: "Vague query",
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

interface InlineRecCard {
  kind: "restaurant" | "dish";
  key: string;
  restaurantId: string;
  restaurantName: string;
  cuisine: string;
  rating: number;
  isOpen: boolean;
  dishId?: string;
  dishName?: string;
  price?: number;
  etaMinutes?: number;
  vegType?: "veg" | "egg" | "nonveg";
  jainFriendly?: boolean;
  spiceLevel?: number;
  safeForUser?: boolean;
}

function extractInlineCards(traces: ToolTraceEntry[]): InlineRecCard[] {
  const seen = new Set<string>();
  const out: InlineRecCard[] = [];

  for (const t of traces) {
    if (t.is_error || !t.output || typeof t.output !== "object") continue;

    if (t.name === "search_restaurants") {
      const list = (
        t.output as {
          restaurants?: Array<{
            id: string;
            name: string;
            cuisine: string;
            rating: number;
            is_open: boolean;
            sample_safe_dishes?: Array<{
              id: string;
              name: string;
              price: number;
              veg_type: "veg" | "egg" | "nonveg";
              jain_friendly: boolean;
              spice_level?: number;
              eta_minutes: number;
            }>;
          }>;
        }
      ).restaurants;
      if (!Array.isArray(list)) continue;
      for (const r of list.slice(0, 4)) {
        if (!r?.id || seen.has(`r:${r.id}`)) continue;
        seen.add(`r:${r.id}`);
        const firstDish = r.sample_safe_dishes?.[0];
        out.push({
          kind: "restaurant",
          key: `r:${r.id}`,
          restaurantId: r.id,
          restaurantName: r.name,
          cuisine: r.cuisine,
          rating: r.rating,
          isOpen: r.is_open,
          dishId: firstDish?.id,
          dishName: firstDish?.name,
          price: firstDish?.price,
          etaMinutes: firstDish?.eta_minutes,
          vegType: firstDish?.veg_type,
          jainFriendly: firstDish?.jain_friendly,
          spiceLevel: firstDish?.spice_level,
          safeForUser: true,
        });
      }
    } else if (t.name === "get_menu") {
      const payload = t.output as {
        restaurant?: { id: string; name: string; cuisine: string; is_open: boolean };
        dishes?: Array<{
          id: string;
          name: string;
          price: number;
          veg_type: "veg" | "egg" | "nonveg";
          jain_friendly: boolean;
          spice_level: number;
          eta_minutes: number;
          rating: number;
          safe_for_user: boolean;
        }>;
      };
      if (!payload.restaurant || !Array.isArray(payload.dishes)) continue;
      const safeDishes = payload.dishes.filter((d) => d.safe_for_user).slice(0, 4);
      for (const d of safeDishes) {
        if (seen.has(`d:${d.id}`)) continue;
        seen.add(`d:${d.id}`);
        out.push({
          kind: "dish",
          key: `d:${d.id}`,
          restaurantId: payload.restaurant.id,
          restaurantName: payload.restaurant.name,
          cuisine: payload.restaurant.cuisine,
          rating: d.rating,
          isOpen: payload.restaurant.is_open,
          dishId: d.id,
          dishName: d.name,
          price: d.price,
          etaMinutes: d.eta_minutes,
          vegType: d.veg_type,
          jainFriendly: d.jain_friendly,
          spiceLevel: d.spice_level,
          safeForUser: d.safe_for_user,
        });
      }
    }
  }
  return out.slice(0, 4);
}

function detectProviderBadge(model?: string, runtime?: HealthRuntimeInfo | null): {
  label: string;
  shortLabel: string;
  isFallback: boolean;
} {
  const active = model || runtime?.model || "gemini";
  const lower = active.toLowerCase();
  const isGroq = lower.includes("llama") || lower.includes("groq") || lower.includes("mixtral");
  if (isGroq) {
    return {
      label: `Groq Fallback · ${active}`,
      shortLabel: "Groq Fallback",
      isFallback: true,
    };
  }
  return {
    label: `Gemini · ${active}${runtime?.thinking_level ? ` (${runtime.thinking_level})` : ""}`,
    shortLabel: "Gemini Primary",
    isFallback: false,
  };
}

const LIVE_STATUS_LABELS: Record<OrderStatus, string> = {
  PLACED: "Order Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/[#>*_~]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function ChatHub({
  user,
  sessionTitle,
  messages,
  suggestions,
  isSending,
  runtime,
  orders = [],
  trackedOrder = null,
  sseConnected = false,
  onSendMessage,
  onNewChat,
  onTrackOrder,
  onSelectRestaurant,
  onQuickAddDish,
}: {
  user: UserProfile | null;
  sessionTitle: string;
  messages: UIMessage[];
  suggestions: SuggestionsResponse | null;
  isSending: boolean;
  runtime: HealthRuntimeInfo | null;
  orders?: TrackedOrder[];
  trackedOrder?: TrackedOrder | null;
  sseConnected?: boolean;
  onSendMessage: (text: string) => void;
  onNewChat: () => void;
  onTrackOrder: (orderId: string) => void;
  onSelectRestaurant: (restaurantId: string, focusDishId?: string) => void;
  onQuickAddDish: (dishId: string, restaurantId: string) => void;
}) {
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const toggleSpeak = (msgId: string, text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    if (speakingMsgId === msgId) {
      synth.cancel();
      setSpeakingMsgId(null);
      return;
    }
    const clean = stripMarkdownForSpeech(text);
    if (!clean) return;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = "en-IN";
    utterance.rate = 1.02;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msgId);
    synth.speak(utterance);
  };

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

  const latestModel = [...messages].reverse().find((m) => m.model)?.model;
  const providerBadge = detectProviderBadge(latestModel, runtime);

  return (
    <section className="flex flex-col h-full bg-cream/70 min-w-0">
      {/* Header */}
      <header className="px-4 sm:px-5 py-3 bg-white/95 backdrop-blur-md border-b border-orange-100 flex items-center justify-between gap-2 shrink-0 z-10">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-sm sm:text-base font-extrabold text-charcoal truncate">
              {sessionTitle || "Genie AI Concierge"}
            </h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-fresh-50 border border-fresh-100 text-fresh-700 text-[10px] font-extrabold">
              <span className="w-1.5 h-1.5 rounded-full bg-fresh-600 animate-pulse" />
              MCP Live
            </span>
          </div>

          {/* Active M5 Safety Shield Badges */}
          {user ? (
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-fresh-50 border border-fresh-100 text-fresh-800 text-[10px] font-extrabold">
                <ShieldCheck className="w-3 h-3 text-fresh-600" />
                {user.diet.toUpperCase()} · {user.city}
              </span>
              {user.allergens.slice(0, 3).map((a) => (
                <span
                  key={a}
                  className="px-1.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[9.5px] font-bold capitalize"
                >
                  ✕ {a.replace("_", " ")}
                </span>
              ))}
              {user.allergens.length > 3 && (
                <span className="text-[9.5px] font-bold text-rose-700">
                  +{user.allergens.length - 3}
                </span>
              )}
            </div>
          ) : (
            <div className="text-[11px] text-stone-500 mt-0.5">Connecting to Genie...</div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Active Provider Status Pill (visible on all sizes) */}
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10.5px] font-mono font-bold ${
              providerBadge.isFallback
                ? "bg-amber-50 border-amber-300 text-amber-900"
                : "bg-cream border-orange-200 text-saffron-800"
            }`}
            title={
              runtime?.groq_configured
                ? `Primary Gemini${runtime.fallback_model ? ` · Fallback: ${runtime.fallback_model}` : ""}`
                : "Active LLM runtime"
            }
          >
            <Zap
              className={`w-3 h-3 shrink-0 ${
                providerBadge.isFallback ? "text-amber-600" : "text-saffron-500"
              }`}
            />
            <span className="hidden xl:inline">{providerBadge.label}</span>
            <span className="xl:hidden">{providerBadge.shortLabel}</span>
          </span>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-orange-200 hover:bg-cream text-[11px] font-extrabold text-charcoal transition-colors"
              title="Start new conversation"
            >
              <RotateCcw className="w-3 h-3 text-saffron-500" />
              <span className="hidden sm:inline">New</span>
            </button>
          )}
        </div>
      </header>

      {/* Scrollable conversation stream */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-5">
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto py-3 sm:py-6 space-y-6 animate-fade-in-up">
            {/* Welcome hero */}
            <div className="text-center space-y-3">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-saffron-500 to-orange-600 shadow-glow flex items-center justify-center text-white">
                <Sparkles className="w-8 h-8" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-charcoal">
                {suggestions?.time_of_day
                  ? suggestions.time_of_day.label_hinglish
                  : "Kya mangwaayein aaj?"}
              </h2>
              <p className="text-sm text-stone-600 max-w-lg mx-auto leading-relaxed">
                Order naturally in <strong>English or Hinglish</strong>. Genie calls remote{" "}
                <code className="font-mono text-xs bg-white px-1.5 py-0.5 rounded-md border border-orange-200 text-saffron-700">
                  /mcp
                </code>{" "}
                tools, enforces your M5 diet &amp; allergen guardrails, and always asks before
                placing an order.
              </p>
            </div>

            {/* Time-of-Day smart suggestion chips */}
            {suggestions && (
              <div className="rounded-2xl bg-white border border-orange-100 shadow-soft p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-saffron-700">
                    <Sun className="w-3.5 h-3.5 text-saffron-500" />
                    {suggestions.time_of_day.label} Picks · {user?.city ?? "your city"}
                  </div>
                  <span className="text-[10.5px] font-bold text-stone-400">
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
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-saffron-50 hover:bg-saffron-100 border border-saffron-200 text-saffron-800 text-xs font-bold transition-colors capitalize"
                    >
                      <Flame className="w-3 h-3 text-saffron-500" />
                      {q}
                    </button>
                  ))}
                </div>

                {suggestions.usuals.length > 0 && (
                  <div className="pt-2.5 border-t border-orange-100 space-y-1.5">
                    <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-stone-400">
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
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cream hover:bg-orange-100/70 border border-orange-200 text-xs font-bold text-charcoal transition-colors"
                          >
                            <RotateCcw className="w-3 h-3 text-saffron-500" />
                            <span>
                              {firstItem?.name ?? "Previous Order"} · {u.restaurant_name}
                            </span>
                            <span className="text-saffron-700 font-extrabold">₹{u.total}</span>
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
                Quick Hinglish &amp; M5 Safety Demo Prompts
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {DEMO_PROMPTS.map((demo) => (
                  <button
                    key={demo.label}
                    type="button"
                    onClick={() => onSendMessage(demo.label)}
                    className={`p-3.5 rounded-2xl border text-left transition-all active:scale-[0.99] shadow-sm ${demo.tone}`}
                  >
                    <div className="text-[10px] font-extrabold uppercase tracking-wider opacity-80 mb-1">
                      {demo.tag}
                    </div>
                    <div className="text-xs font-extrabold leading-snug">
                      &ldquo;{demo.label}&rdquo;
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.map((msg) => {
              const inlineCards =
                msg.role === "assistant" ? extractInlineCards(msg.tool_traces) : [];
              const msgProvider =
                msg.role === "assistant" && msg.model
                  ? detectProviderBadge(msg.model, runtime)
                  : null;

              return (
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
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold border shadow-sm ${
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
                                  : "Injection Neutralized"}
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
                      <div className="rounded-2xl rounded-tr-md bg-gradient-to-br from-charcoal to-stone-800 text-white px-4 py-2.5 text-sm font-medium leading-relaxed shadow-soft">
                        {msg.text}
                      </div>
                    ) : (
                      <div className="rounded-2xl rounded-tl-md bg-white border border-orange-100 px-4 py-3.5 shadow-soft space-y-2">
                        {msg.text ? (
                          <div className="genie-prose">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                          </div>
                        ) : msg.is_streaming ? (
                          <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-stone-500">
                            <span className="inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-saffron-500 typing-dot" />
                              <span className="w-1.5 h-1.5 rounded-full bg-saffron-500 typing-dot" />
                              <span className="w-1.5 h-1.5 rounded-full bg-saffron-500 typing-dot" />
                            </span>
                            <span>{msg.status_text || "Genie is thinking..."}</span>
                          </div>
                        ) : null}

                        {msg.is_streaming && msg.text && (
                          <span className="inline-block w-1.5 h-4 bg-saffron-500 rounded-sm animate-pulse ml-0.5 align-middle" />
                        )}

                        {msg.error_text && (
                          <div className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>{msg.error_text}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Rich Inline Food & Dish Recommendation Cards */}
                    {msg.role === "assistant" && inlineCards.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {inlineCards.map((card) => (
                          <div
                            key={card.key}
                            className="rounded-2xl bg-white border border-orange-100 overflow-hidden shadow-soft hover:shadow-card-hover transition-all flex gap-2.5 p-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectRestaurant(card.restaurantId, card.dishId)}
                              className="w-20 h-20 rounded-xl overflow-hidden shrink-0 border border-orange-100"
                            >
                              <FoodVisual
                                cuisine={card.cuisine}
                                name={card.dishName ?? card.restaurantName}
                                className="w-full h-full"
                              />
                            </button>
                            <div className="min-w-0 flex-1 flex flex-col justify-between">
                              <div>
                                <div className="flex items-center justify-between gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSelectRestaurant(card.restaurantId, card.dishId)
                                    }
                                    className="text-xs font-extrabold text-charcoal hover:text-saffron-600 truncate"
                                  >
                                    {card.kind === "dish" ? card.dishName : card.restaurantName}
                                  </button>
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-fresh-600 text-white text-[9.5px] font-extrabold shrink-0">
                                    <Star className="w-2.5 h-2.5 fill-white" />
                                    {card.rating.toFixed(1)}
                                  </span>
                                </div>
                                {card.kind === "dish" ? (
                                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                    {card.vegType && (
                                      <VegIndicator
                                        vegType={card.vegType}
                                        jainFriendly={card.jainFriendly}
                                        size="xs"
                                      />
                                    )}
                                    <span className="text-[10.5px] font-semibold text-stone-500 truncate">
                                      {card.restaurantName}
                                    </span>
                                  </div>
                                ) : card.dishName ? (
                                  <div className="flex items-center gap-1 mt-1">
                                    {card.vegType && (
                                      <VegIndicator
                                        vegType={card.vegType}
                                        jainFriendly={card.jainFriendly}
                                        size="xs"
                                      />
                                    )}
                                    <span className="text-[11px] font-semibold text-stone-700 truncate">
                                      {card.dishName}
                                    </span>
                                  </div>
                                ) : (
                                  <div className="text-[10.5px] text-stone-500 truncate mt-0.5">
                                    {card.cuisine}
                                  </div>
                                )}
                                {card.spiceLevel !== undefined && (
                                  <div className="mt-1">
                                    <SpiceIndicator level={card.spiceLevel} />
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center justify-between gap-1 pt-1">
                                <span className="text-[10.5px] font-bold text-stone-500">
                                  {card.price !== undefined
                                    ? `₹${card.price}${card.etaMinutes ? ` · ${card.etaMinutes}m` : ""}`
                                    : card.restaurantId}
                                </span>
                                {card.dishId && card.isOpen ? (
                                  <button
                                    type="button"
                                    onClick={() => onQuickAddDish(card.dishId!, card.restaurantId)}
                                    className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg bg-saffron-50 hover:bg-saffron-500 text-saffron-700 hover:text-white border border-saffron-200 text-[10.5px] font-extrabold transition-colors"
                                  >
                                    <Plus className="w-3 h-3" />
                                    Add
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onSelectRestaurant(card.restaurantId)}
                                    className="text-[10.5px] font-extrabold text-saffron-600 hover:underline"
                                  >
                                    Menu →
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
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
                                messages.findIndex(
                                  (m) => m.order_placed?.order_id === latestPlacedOrderId,
                                ),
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

                    {/* Order Placed Confirmation Card (G3 live SSE status inside chat) */}
                    {msg.role === "assistant" && msg.order_placed && (() => {
                      const placed = msg.order_placed;
                      const live =
                        trackedOrder?.order_id === placed.order_id
                          ? trackedOrder
                          : orders.find((o) => o.order_id === placed.order_id) ?? null;
                      const status: OrderStatus = live?.status ?? placed.status ?? "PLACED";
                      const stepIdx = ORDER_STEPS.indexOf(status);
                      const isLiveActive =
                        sseConnected &&
                        trackedOrder?.order_id === placed.order_id &&
                        status !== "DELIVERED" &&
                        status !== "CANCELLED";
                      const latestEvent =
                        live?.timeline && live.timeline.length > 0
                          ? live.timeline[live.timeline.length - 1]
                          : null;
                      return (
                        <div className="rounded-2xl border border-fresh-100 bg-gradient-to-r from-fresh-50 to-emerald-50/70 p-4 space-y-3 shadow-soft">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 shadow-glow-green ${status === "CANCELLED" ? "bg-rose-600" : "bg-fresh-600"}`}>
                                <CheckCircle2 className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm font-extrabold text-fresh-800">
                                    {LIVE_STATUS_LABELS[status]} · {placed.restaurant.name}
                                  </span>
                                  {isLiveActive && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/80 border border-fresh-200 text-[10px] font-extrabold text-fresh-700">
                                      <Radio className="w-2.5 h-2.5 animate-pulse" />
                                      Live
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-fresh-700 flex items-center gap-2 flex-wrap">
                                  <span className="font-mono font-bold">
                                    {placed.order_id}
                                  </span>
                                  <span>•</span>
                                  <span className="font-extrabold">₹{placed.total}</span>
                                  <span>•</span>
                                  <span>ETA {live?.remaining_eta_minutes ?? placed.eta_minutes} min</span>
                                </div>
                                {latestEvent?.message && (
                                  <div className="text-[11px] text-fresh-700/90 mt-0.5 truncate">
                                    {latestEvent.message}
                                  </div>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onTrackOrder(placed.order_id)}
                              className="px-3.5 py-2 rounded-xl bg-fresh-600 hover:bg-fresh-700 text-white text-xs font-extrabold transition-colors shrink-0"
                            >
                              Track Live →
                            </button>
                          </div>

                          {status !== "CANCELLED" && (
                            <div className="grid grid-cols-5 gap-1.5" aria-label={`Order progress: ${LIVE_STATUS_LABELS[status]}`}>
                              {ORDER_STEPS.map((step, idx) => (
                                <div key={step} className="space-y-1">
                                  <div
                                    className={`h-1.5 rounded-full transition-colors ${
                                      idx <= stepIdx ? "bg-fresh-600" : "bg-fresh-100"
                                    }`}
                                  />
                                  <div className="text-[9px] font-semibold text-fresh-800/70 truncate">
                                    {LIVE_STATUS_LABELS[step]}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Telemetry micro-footer */}
                    {msg.role === "assistant" &&
                      !msg.is_streaming &&
                      msg.latency_ms !== undefined && (
                        <div className="flex flex-wrap items-center gap-3 px-1 text-[10.5px] font-mono text-stone-400">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {(msg.latency_ms / 1000).toFixed(2)}s
                          </span>
                          {msg.tool_traces.length > 0 && (
                            <span>
                              {msg.tool_traces.length} tool call
                              {msg.tool_traces.length > 1 ? "s" : ""}
                            </span>
                          )}
                          {msg.usage && msg.usage.total_tokens > 0 && (
                            <span>{msg.usage.total_tokens.toLocaleString()} tokens</span>
                          )}
                          {msgProvider && (
                            <span
                              className={
                                msgProvider.isFallback
                                  ? "text-amber-700 font-bold"
                                  : "text-saffron-600 font-semibold"
                              }
                            >
                              {msgProvider.isFallback ? "Groq fallback" : msg.model}
                            </span>
                          )}
                          {msg.text && (
                            <button
                              type="button"
                              onClick={() => toggleSpeak(msg.id, msg.text)}
                              title={speakingMsgId === msg.id ? "Stop reading" : "Read reply aloud"}
                              aria-label={speakingMsgId === msg.id ? "Stop reading" : "Read reply aloud"}
                              className="inline-flex items-center gap-1 text-stone-400 hover:text-saffron-600 transition-colors"
                            >
                              {speakingMsgId === msg.id ? (
                                <>
                                  <VolumeX className="w-3 h-3" />
                                  <span>Stop</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3 h-3" />
                                  <span>Speak</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                  </div>

                  {msg.role === "user" && (
                    <div className="w-8 h-8 rounded-xl bg-saffron-100 text-saffron-700 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Composer + Persistent Quick Prompts */}
      <div className="p-3 sm:px-6 sm:pb-4 pt-2 bg-white/95 backdrop-blur-md border-t border-orange-100 shrink-0 space-y-2">
        {messages.length > 0 && (
          <div className="max-w-3xl mx-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {DEMO_PROMPTS.map((demo) => (
              <button
                key={demo.short}
                type="button"
                disabled={isSending}
                onClick={() => onSendMessage(demo.label)}
                className="shrink-0 px-2.5 py-1 rounded-full bg-cream hover:bg-saffron-50 border border-orange-200/80 hover:border-saffron-300 text-[10.5px] font-bold text-stone-600 hover:text-saffron-800 transition-colors disabled:opacity-50"
              >
                {demo.short}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="max-w-3xl mx-auto">
          <div className="flex items-end gap-2 bg-cream border border-orange-200 focus-within:border-saffron-400 focus-within:ring-2 focus-within:ring-saffron-500/20 focus-within:bg-white rounded-2xl p-2 transition-all shadow-sm">
            <button
              type="button"
              onClick={toggleVoice}
              title={listening ? "Stop voice input" : "Voice input (English / Hinglish)"}
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                listening
                  ? "bg-rose-500 text-white animate-pulse"
                  : "text-stone-500 hover:bg-orange-100 hover:text-charcoal"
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
              className="flex-1 resize-none bg-transparent text-sm text-charcoal placeholder:text-stone-400 py-2 px-1 focus:outline-none max-h-[120px]"
            />

            <button
              type="submit"
              disabled={!input.trim() || isSending}
              className="h-9 px-4 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-glow transition-all disabled:opacity-40 disabled:shadow-none shrink-0"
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
              Always previews before placing · Double confirm &gt; ₹2,000
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
