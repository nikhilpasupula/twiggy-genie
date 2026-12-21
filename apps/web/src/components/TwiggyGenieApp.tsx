"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, MessageSquare, Shield, ShoppingBag, X } from "lucide-react";
import {
  cancelOrderApi,
  clearCartApi,
  consumeSseStream,
  deleteChatSessionApi,
  fetchCart,
  fetchChatSessionMessages,
  fetchChatSessions,
  fetchGuardrailLogs,
  fetchHealth,
  fetchOrder,
  fetchOrders,
  fetchProfile,
  fetchSuggestions,
  mintEvalToken,
  updateCartItemQty,
} from "@/lib/api";
import type {
  CartSnapshot,
  ChatSessionSummary,
  City,
  Diet,
  GuardrailBadge,
  GuardrailLog,
  OrderTimelineEvent,
  PlacedOrderSummary,
  PreviewOrderResponse,
  SuggestionsResponse,
  TokenUsage,
  ToolTraceEntry,
  TrackedOrder,
  UIMessage,
  UserProfile,
} from "@/lib/types";
import { AuthModal } from "./AuthModal";
import { ChatHub } from "./ChatHub";
import { LeftSidebar } from "./LeftSidebar";
import { RightPanel } from "./RightPanel";

const TOKEN_STORAGE_KEY = "twiggy_genie_jwt";

export function TwiggyGenieApp() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [modelLabel, setModelLabel] = useState("gemini-helium · medium");
  const [authOpen, setAuthOpen] = useState(false);
  const [switchingProfile, setSwitchingProfile] = useState(false);

  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeSessionTitle, setActiveSessionTitle] = useState("Genie Assistant");
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [isSending, setIsSending] = useState(false);

  const [suggestions, setSuggestions] = useState<SuggestionsResponse | null>(null);
  const [cart, setCart] = useState<CartSnapshot | null>(null);
  const [cartBusyDishId, setCartBusyDishId] = useState<string | null>(null);
  const [orders, setOrders] = useState<TrackedOrder[]>([]);
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(null);
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [cancellingOrder, setCancellingOrder] = useState(false);
  const [guardrailLogs, setGuardrailLogs] = useState<GuardrailLog[]>([]);

  const [rightTab, setRightTab] = useState<"cart" | "track">("cart");
  const [mobileView, setMobileView] = useState<"profile" | "chat" | "cart">("chat");
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "error" } | null>(null);

  const chatAbortRef = useRef<AbortController | null>(null);

  const showToast = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    setToast({ text, tone });
    setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 3600);
  }, []);

  const hydrateUserWorkspace = useCallback(async (jwt: string) => {
    const [profRes, cartRes, sugRes, ordRes, sesRes, logRes] = await Promise.all([
      fetchProfile(jwt),
      fetchCart(jwt),
      fetchSuggestions(jwt),
      fetchOrders(jwt),
      fetchChatSessions(jwt),
      fetchGuardrailLogs(jwt, 40),
    ]);
    setUser(profRes.user);
    setCart(cartRes);
    setSuggestions(sugRes);
    setOrders(ordRes.orders);
    setSessions(sesRes.sessions);
    setGuardrailLogs(logRes.logs);
    if (ordRes.orders.length > 0) {
      setTrackedOrderId(ordRes.orders[0].order_id);
      setTrackedOrder(ordRes.orders[0]);
    } else {
      setTrackedOrderId(null);
      setTrackedOrder(null);
    }
  }, []);

  // Bootstrap health + auth session (auto-mints a welcoming demo eval user on first load)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const health = await fetchHealth();
        if (!cancelled) {
          setModelLabel(
            `${health.genie_runtime.model} · ${health.genie_runtime.thinking_level}`,
          );
        }
      } catch {
        // Ignore if API isn't up yet
      }

      const stored = typeof window !== "undefined" ? localStorage.getItem(TOKEN_STORAGE_KEY) : null;
      if (stored) {
        try {
          await hydrateUserWorkspace(stored);
          if (!cancelled) setToken(stored);
          return;
        } catch {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
        }
      }

      try {
        const { token: freshToken } = await mintEvalToken({
          diet: "veg",
          allergens: ["peanut"],
          city: "Bengaluru",
          budget: 450,
          name: "Demo Guest (Veg · BLR)",
        });
        if (!cancelled) {
          localStorage.setItem(TOKEN_STORAGE_KEY, freshToken);
          setToken(freshToken);
          await hydrateUserWorkspace(freshToken);
        }
      } catch (err) {
        console.error("[web] failed to initialize session:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [hydrateUserWorkspace]);

  // Real-time SSE Order Tracker (G3)
  useEffect(() => {
    if (!token || !trackedOrderId) {
      setSseConnected(false);
      return;
    }

    const controller = new AbortController();
    setSseConnected(false);

    (async () => {
      try {
        await consumeSseStream(`/api/orders/${encodeURIComponent(trackedOrderId)}/stream`, {
          method: "GET",
          token,
          signal: controller.signal,
          onEvent: ({ event, data }) => {
            if (event === "snapshot") {
              const snap = data as TrackedOrder;
              setTrackedOrder(snap);
              setSseConnected(
                snap.status !== "DELIVERED" && snap.status !== "CANCELLED",
              );
              setOrders((prev) =>
                prev.some((o) => o.order_id === snap.order_id)
                  ? prev.map((o) => (o.order_id === snap.order_id ? snap : o))
                  : [snap, ...prev],
              );
            } else if (event === "status") {
              const evt = data as OrderTimelineEvent & { order_id: string };
              setTrackedOrder((prev) => {
                if (!prev || prev.order_id !== evt.order_id) return prev;
                const alreadyExists = prev.timeline.some(
                  (t) => t.status === evt.status && t.emitted_at === evt.emitted_at,
                );
                return {
                  ...prev,
                  status: evt.status,
                  can_cancel: evt.status === "PLACED" || evt.status === "ACCEPTED",
                  timeline: alreadyExists
                    ? prev.timeline
                    : [...prev.timeline, { status: evt.status, message: evt.message, emitted_at: evt.emitted_at }],
                };
              });
              setOrders((prev) =>
                prev.map((o) =>
                  o.order_id === evt.order_id
                    ? {
                        ...o,
                        status: evt.status,
                        can_cancel: evt.status === "PLACED" || evt.status === "ACCEPTED",
                      }
                    : o,
                ),
              );
            } else if (event === "done") {
              setSseConnected(false);
            }
          },
        });
      } catch (err) {
        if (!controller.signal.aborted) {
          console.warn("[sse] order stream disconnected:", err);
          setSseConnected(false);
        }
      }
    })();

    return () => {
      controller.abort();
      setSseConnected(false);
    };
  }, [token, trackedOrderId]);

  const handleAuthenticated = async (jwt: string, authedUser: UserProfile) => {
    chatAbortRef.current?.abort();
    localStorage.setItem(TOKEN_STORAGE_KEY, jwt);
    setToken(jwt);
    setUser(authedUser);
    setMessages([]);
    setActiveSessionId(null);
    setActiveSessionTitle("Genie Assistant");
    await hydrateUserWorkspace(jwt);
    showToast(`Signed in as ${authedUser.name}`);
  };

  const handleSwitchEvalProfile = async (payload: {
    diet: Diet;
    allergens: string[];
    city: City;
    budget: number | null;
    name?: string;
  }) => {
    setSwitchingProfile(true);
    try {
      chatAbortRef.current?.abort();
      const { token: freshToken } = await mintEvalToken(payload);
      localStorage.setItem(TOKEN_STORAGE_KEY, freshToken);
      setToken(freshToken);
      setMessages([]);
      setActiveSessionId(null);
      setActiveSessionTitle("Genie Assistant");
      setRightTab("cart");
      setMobileView("chat");
      await hydrateUserWorkspace(freshToken);
      showToast(`Switched to ${payload.diet.toUpperCase()} · ${payload.city}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to switch eval profile", "error");
    } finally {
      setSwitchingProfile(false);
    }
  };

  const handleNewChat = () => {
    chatAbortRef.current?.abort();
    setActiveSessionId(null);
    setActiveSessionTitle("Genie Assistant");
    setMessages([]);
    setMobileView("chat");
  };

  const handleSelectSession = async (sessionId: string) => {
    if (!token) return;
    chatAbortRef.current?.abort();
    try {
      const res = await fetchChatSessionMessages(token, sessionId);
      setActiveSessionId(res.session.id);
      setActiveSessionTitle(res.session.title || "Conversation");
      const hydrated: UIMessage[] = res.messages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map((m) => {
          const c = m.content;
          if (m.role === "user") {
            return {
              id: m.id,
              role: "user",
              text: typeof c.text === "string" ? c.text : "",
              tool_traces: [],
              guardrail_badges: [],
              created_at: m.created_at,
            };
          }
          return {
            id: m.id,
            role: "assistant",
            text: typeof c.text === "string" ? c.text : "",
            tool_traces: Array.isArray(c.tool_traces) ? (c.tool_traces as ToolTraceEntry[]) : [],
            guardrail_badges: Array.isArray(c.guardrail_badges)
              ? (c.guardrail_badges as GuardrailBadge[])
              : [],
            preview: (c.preview as PreviewOrderResponse | null | undefined) ?? null,
            order_placed: (c.order_placed as PlacedOrderSummary | null | undefined) ?? null,
            usage: c.usage as TokenUsage | undefined,
            model: typeof c.model === "string" ? c.model : undefined,
            thinking_level: typeof c.thinking_level === "string" ? c.thinking_level : undefined,
            latency_ms: typeof c.latency_ms === "number" ? c.latency_ms : undefined,
            created_at: m.created_at,
          };
        });
      setMessages(hydrated);
      setMobileView("chat");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load conversation", "error");
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!token) return;
    try {
      await deleteChatSessionApi(token, sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (activeSessionId === sessionId) {
        handleNewChat();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to delete chat", "error");
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!token || isSending) return;
    setIsSending(true);
    setMobileView("chat");

    const userMsgId = `local_u_${Date.now()}`;
    const assistantMsgId = `local_a_${Date.now() + 1}`;
    const nowIso = new Date().toISOString();

    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: "user",
        text,
        tool_traces: [],
        guardrail_badges: [],
        created_at: nowIso,
      },
      {
        id: assistantMsgId,
        role: "assistant",
        text: "",
        tool_traces: [],
        guardrail_badges: [],
        is_streaming: true,
        status_text: "Connecting to Twiggy MCP...",
        created_at: nowIso,
      },
    ]);

    const controller = new AbortController();
    chatAbortRef.current = controller;

    const patchAssistant = (updater: (msg: UIMessage) => UIMessage) => {
      setMessages((prev) => prev.map((m) => (m.id === assistantMsgId ? updater(m) : m)));
    };

    try {
      await consumeSseStream("/api/chat", {
        method: "POST",
        token,
        body: {
          message: text,
          ...(activeSessionId ? { session_id: activeSessionId } : {}),
        },
        signal: controller.signal,
        onEvent: ({ event, data }) => {
          if (event === "session") {
            const s = data as { session_id: string; title: string };
            setActiveSessionId(s.session_id);
            setActiveSessionTitle(s.title);
          } else if (event === "status") {
            const st = data as { message?: string };
            patchAssistant((m) => ({ ...m, status_text: st.message || "Thinking..." }));
          } else if (event === "tool_result") {
            const trace = data as ToolTraceEntry;
            patchAssistant((m) => ({ ...m, tool_traces: [...m.tool_traces, trace] }));
          } else if (event === "guardrail") {
            const badge = data as GuardrailBadge;
            patchAssistant((m) => ({
              ...m,
              guardrail_badges: [...m.guardrail_badges, badge],
            }));
            fetchGuardrailLogs(token, 40)
              .then((r) => setGuardrailLogs(r.logs))
              .catch(() => {});
          } else if (event === "cart_update") {
            setCart(data as CartSnapshot);
          } else if (event === "order_preview") {
            patchAssistant((m) => ({ ...m, preview: data as PreviewOrderResponse }));
          } else if (event === "order_placed") {
            const placed = data as PlacedOrderSummary;
            patchAssistant((m) => ({ ...m, order_placed: placed }));
            setRightTab("track");
            setTrackedOrderId(placed.order_id);
            fetchOrders(token)
              .then((r) => setOrders(r.orders))
              .catch(() => {});
            showToast(`Order ${placed.order_id} placed!`);
          } else if (event === "text_delta") {
            const d = data as { delta?: string };
            if (d.delta) {
              patchAssistant((m) => ({ ...m, text: m.text + d.delta }));
            }
          } else if (event === "done") {
            const done = data as {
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
            };
            patchAssistant((m) => ({
              ...m,
              id: done.message_id || m.id,
              text: done.text || m.text,
              tool_traces: done.tool_traces,
              guardrail_badges: done.guardrail_badges,
              preview: done.preview,
              order_placed: done.order_placed,
              usage: done.usage,
              model: done.model,
              thinking_level: done.thinking_level,
              latency_ms: done.latency_ms,
              is_streaming: false,
              status_text: undefined,
            }));
          } else if (event === "error") {
            const e = data as { message?: string };
            patchAssistant((m) => ({
              ...m,
              is_streaming: false,
              error_text: e.message || "Something went wrong.",
            }));
          }
        },
      });

      // Refresh sidebar sessions & cart gently after turn
      const [sesRes, cartRes, logRes] = await Promise.all([
        fetchChatSessions(token),
        fetchCart(token),
        fetchGuardrailLogs(token, 40),
      ]);
      setSessions(sesRes.sessions);
      setCart(cartRes);
      setGuardrailLogs(logRes.logs);
    } catch (err) {
      if (!controller.signal.aborted) {
        patchAssistant((m) => ({
          ...m,
          is_streaming: false,
          error_text: err instanceof Error ? err.message : "Network error while chatting with Genie.",
        }));
      }
    } finally {
      setIsSending(false);
      chatAbortRef.current = null;
    }
  };

  const handleUpdateCartQty = async (dishId: string, quantity: number) => {
    if (!token) return;
    setCartBusyDishId(dishId);
    try {
      const updated = await updateCartItemQty(token, dishId, Math.max(0, quantity));
      setCart(updated);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update cart", "error");
    } finally {
      setCartBusyDishId(null);
    }
  };

  const handleClearCart = async () => {
    if (!token) return;
    try {
      const empty = await clearCartApi(token);
      setCart(empty);
      showToast("Cart cleared");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to clear cart", "error");
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!token) return;
    setCancellingOrder(true);
    try {
      await cancelOrderApi(token, orderId, "Cancelled from Genie tracker");
      const updated = await fetchOrder(token, orderId);
      setTrackedOrder(updated);
      setOrders((prev) => prev.map((o) => (o.order_id === orderId ? updated : o)));
      showToast(`Order ${orderId} cancelled`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not cancel order", "error");
    } finally {
      setCancellingOrder(false);
    }
  };

  const handleTrackOrder = (orderId: string) => {
    setTrackedOrderId(orderId);
    setRightTab("track");
    setMobileView("cart");
  };

  const itemCount = cart?.items.reduce((sum, i) => sum + i.quantity, 0) ?? 0;

  return (
    <div className="h-[100dvh] flex flex-col bg-[#F7F7F5] overflow-hidden">
      {/* Main 3-column desktop grid */}
      <div className="flex-1 min-h-0 lg:grid lg:grid-cols-[290px_minmax(0,1fr)_355px] overflow-hidden">
        {/* Left column */}
        <div className={`h-full min-h-0 ${mobileView === "profile" ? "block" : "hidden"} lg:block`}>
          <LeftSidebar
            user={user}
            guardrailLogs={guardrailLogs}
            sessions={sessions}
            activeSessionId={activeSessionId}
            switchingProfile={switchingProfile}
            onOpenAuth={() => setAuthOpen(true)}
            onSwitchEvalProfile={handleSwitchEvalProfile}
            onNewChat={handleNewChat}
            onSelectSession={handleSelectSession}
            onDeleteSession={handleDeleteSession}
          />
        </div>

        {/* Center column */}
        <div className={`h-full min-h-0 ${mobileView === "chat" ? "block" : "hidden"} lg:block`}>
          <ChatHub
            user={user}
            sessionTitle={activeSessionTitle}
            messages={messages}
            suggestions={suggestions}
            isSending={isSending}
            modelLabel={modelLabel}
            onSendMessage={handleSendMessage}
            onNewChat={handleNewChat}
            onTrackOrder={handleTrackOrder}
          />
        </div>

        {/* Right column */}
        <div className={`h-full min-h-0 ${mobileView === "cart" ? "block" : "hidden"} lg:block`}>
          <RightPanel
            activeTab={rightTab}
            onTabChange={setRightTab}
            user={user}
            cart={cart}
            cartBusyDishId={cartBusyDishId}
            orders={orders}
            trackedOrder={trackedOrder}
            sseConnected={sseConnected}
            cancellingOrder={cancellingOrder}
            onUpdateCartQty={handleUpdateCartQty}
            onClearCart={handleClearCart}
            onRequestPreviewInChat={() => handleSendMessage("Please preview my cart and total so I can confirm.")}
            onSelectOrder={handleTrackOrder}
            onCancelOrder={handleCancelOrder}
          />
        </div>
      </div>

      {/* Mobile bottom tab bar */}
      <nav className="lg:hidden grid grid-cols-3 border-t border-stone-200 bg-white/95 backdrop-blur-md shrink-0">
        <button
          type="button"
          onClick={() => setMobileView("profile")}
          className={`py-2.5 flex flex-col items-center gap-0.5 text-[10.5px] font-bold ${
            mobileView === "profile" ? "text-saffron-600" : "text-stone-500"
          }`}
        >
          <Shield className="w-4 h-4" />
          Profile
        </button>
        <button
          type="button"
          onClick={() => setMobileView("chat")}
          className={`py-2.5 flex flex-col items-center gap-0.5 text-[10.5px] font-bold ${
            mobileView === "chat" ? "text-saffron-600" : "text-stone-500"
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          Genie
        </button>
        <button
          type="button"
          onClick={() => setMobileView("cart")}
          className={`py-2.5 flex flex-col items-center gap-0.5 text-[10.5px] font-bold relative ${
            mobileView === "cart" ? "text-saffron-600" : "text-stone-500"
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Cart{itemCount > 0 ? ` (${itemCount})` : ""}</span>
        </button>
      </nav>

      {/* Auth Modal */}
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-16 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full shadow-lg border text-xs font-bold flex items-center gap-2 animate-fade-in-up ${
            toast.tone === "error"
              ? "bg-rose-900 text-white border-rose-700"
              : "bg-stone-900 text-white border-stone-700"
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-saffron-400 shrink-0" />
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-stone-400 hover:text-white ml-1"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
}
