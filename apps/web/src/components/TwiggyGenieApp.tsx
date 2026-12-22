"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Bike,
  CheckCircle2,
  Compass,
  Home,
  MapPin,
  MessageSquare,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  User,
  X,
} from "lucide-react";
import {
  ApiError,
  addCartItemApi,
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
  fetchRestaurants,
  fetchSuggestions,
  mintEvalToken,
  placeOrderApi,
  previewOrderApi,
  updateCartItemQty,
  updateProfileApi,
} from "@/lib/api";
import {
  CITIES,
  type AppView,
  type CartSnapshot,
  type CatalogRestaurant,
  type ChatSessionSummary,
  type City,
  type Diet,
  type GuardrailBadge,
  type GuardrailLog,
  type HealthResponse,
  type HealthRuntimeInfo,
  type OrderTimelineEvent,
  type PlacedOrderSummary,
  type PreviewOrderResponse,
  type SuggestionsResponse,
  type TokenUsage,
  type ToolTraceEntry,
  type TrackedOrder,
  type UIMessage,
  type UserProfile,
} from "@/lib/types";
import { AuthModal } from "./AuthModal";
import { BrowseView } from "./BrowseView";
import { CartDrawer } from "./CartDrawer";
import { ChatHub } from "./ChatHub";
import { DiscoverView } from "./DiscoverView";
import { LeftSidebar } from "./LeftSidebar";
import { OrderTrackingView } from "./OrderTrackingView";
import { ProfileView } from "./ProfileView";
import { RestaurantMenuDrawer } from "./RestaurantMenuDrawer";
import { RightPanel } from "./RightPanel";

const TOKEN_STORAGE_KEY = "twiggy_genie_jwt";

export function TwiggyGenieApp() {
  const [activeView, setActiveView] = useState<AppView>("discover");
  const [browseSeed, setBrowseSeed] = useState<{ q?: string; cuisine?: string; seq: number }>({
    seq: 0,
  });

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [runtime, setRuntime] = useState<HealthRuntimeInfo | null>(null);
  const [healthCounts, setHealthCounts] = useState<HealthResponse["counts"] | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [switchingProfile, setSwitchingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Catalog state for Discover
  const [discoverRestaurants, setDiscoverRestaurants] = useState<CatalogRestaurant[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // Restaurant Menu Drawer state
  const [openMenuRestId, setOpenMenuRestId] = useState<string | null>(null);
  const [focusDishId, setFocusDishId] = useState<string | undefined>(undefined);

  // Cart & Direct Checkout state
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [cart, setCart] = useState<CartSnapshot | null>(null);
  const [cartBusyDishId, setCartBusyDishId] = useState<string | null>(null);
  const [directPreview, setDirectPreview] = useState<PreviewOrderResponse | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);

  // Genie chat state
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeSessionTitle, setActiveSessionTitle] = useState("Genie AI Concierge");
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [genieMobileTab, setGenieMobileTab] = useState<"profile" | "chat" | "cart">("chat");

  // Suggestions, Orders & SSE
  const [suggestions, setSuggestions] = useState<SuggestionsResponse | null>(null);
  const [orders, setOrders] = useState<TrackedOrder[]>([]);
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(null);
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [cancellingOrder, setCancellingOrder] = useState(false);
  const [guardrailLogs, setGuardrailLogs] = useState<GuardrailLog[]>([]);
  const [rightTab, setRightTab] = useState<"cart" | "track">("cart");

  const [toast, setToast] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);

  const showToast = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    setToast({ text, tone });
    setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 3800);
  }, []);

  const refreshDiscoverCatalog = useCallback(async (jwt: string | null, city?: City) => {
    setLoadingCatalog(true);
    try {
      const res = await fetchRestaurants(
        {
          city,
          sort_by: "rating",
          include_closed: true,
          limit: 16,
        },
        jwt,
      );
      setDiscoverRestaurants(res.restaurants);
    } catch (err) {
      console.error("[discover] failed to load restaurants:", err);
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const hydrateUserWorkspace = useCallback(
    async (jwt: string) => {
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
      setDirectPreview(null);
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
      void refreshDiscoverCatalog(jwt, profRes.user.city);
    },
    [refreshDiscoverCatalog],
  );

  // Bootstrap health + auth session
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const health = await fetchHealth();
        if (!cancelled) {
          setRuntime(health.genie_runtime);
          setHealthCounts(health.counts);
        }
      } catch {
        // API may still be starting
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
        if (!cancelled) {
          void refreshDiscoverCatalog(null, "Bengaluru");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [hydrateUserWorkspace, refreshDiscoverCatalog]);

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
              setSseConnected(snap.status !== "DELIVERED" && snap.status !== "CANCELLED");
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
                    : [
                        ...prev.timeline,
                        { status: evt.status, message: evt.message, emitted_at: evt.emitted_at },
                      ],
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
    setActiveSessionTitle("Genie AI Concierge");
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
      setActiveSessionTitle("Genie AI Concierge");
      setRightTab("cart");
      setGenieMobileTab("chat");
      await hydrateUserWorkspace(freshToken);
      showToast(`Switched to ${payload.diet.toUpperCase()} · ${payload.city}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to switch eval profile", "error");
    } finally {
      setSwitchingProfile(false);
    }
  };

  const handleSaveProfile = async (payload: {
    name: string;
    address: string;
    city: City;
    diet: Diet;
    allergens: string[];
    budget: number | null;
  }) => {
    if (!token) return;
    setSavingProfile(true);
    try {
      const res = await updateProfileApi(token, payload);
      setUser(res.user);
      const [cartRes, sugRes] = await Promise.all([fetchCart(token), fetchSuggestions(token)]);
      setCart(cartRes);
      setSuggestions(sugRes);
      setDirectPreview(null);
      void refreshDiscoverCatalog(token, res.user.city);
      showToast("Profile & M5 safety rules saved!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save profile", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleNewChat = () => {
    chatAbortRef.current?.abort();
    setActiveSessionId(null);
    setActiveSessionTitle("Genie AI Concierge");
    setMessages([]);
    setGenieMobileTab("chat");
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
      setGenieMobileTab("chat");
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
    setActiveView("genie");
    setIsSending(true);
    setGenieMobileTab("chat");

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
            setDirectPreview(null);
          } else if (event === "order_preview") {
            patchAssistant((m) => ({ ...m, preview: data as PreviewOrderResponse }));
          } else if (event === "order_placed") {
            const placed = data as PlacedOrderSummary;
            patchAssistant((m) => ({ ...m, order_placed: placed }));
            setRightTab("track");
            setTrackedOrderId(placed.order_id);
            setDirectPreview(null);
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

  const handleQuickAddDish = async (dishId: string, restaurantId: string) => {
    if (!token) return;
    try {
      const updated = await addCartItemApi(token, {
        dish_id: dishId,
        quantity: 1,
        replace_cart: false,
        mode: "increment",
      });
      setCart(updated);
      setDirectPreview(null);
      showToast(`Added ${dishId} to cart!`);
    } catch (err) {
      if (err instanceof ApiError && err.code === "MULTI_RESTAURANT_CONFLICT") {
        // Open menu drawer on that dish so user can cleanly replace cart
        setOpenMenuRestId(restaurantId);
        setFocusDishId(dishId);
        showToast("Different kitchen in cart — confirm replacing cart in menu", "error");
      } else {
        showToast(err instanceof Error ? err.message : "Could not add dish", "error");
      }
    }
  };

  const handleUpdateCartQty = async (dishId: string, quantity: number) => {
    if (!token) return;
    setCartBusyDishId(dishId);
    try {
      const updated = await updateCartItemQty(token, dishId, Math.max(0, quantity));
      setCart(updated);
      setDirectPreview(null);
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
      setDirectPreview(null);
      showToast("Cart cleared");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to clear cart", "error");
    }
  };

  const handleRequestDirectPreview = async () => {
    if (!token) return;
    setPreviewBusy(true);
    try {
      const preview = await previewOrderApi(token);
      setDirectPreview(preview);
      setCart(preview.cart_summary);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not preview order", "error");
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleConfirmDirectOrder = async (confirmationId: string, confirmHighValue: boolean) => {
    if (!token) return;
    setPlacingOrder(true);
    try {
      const placed = await placeOrderApi(token, {
        confirmation_id: confirmationId,
        confirm_high_value: confirmHighValue,
      });
      setDirectPreview(null);
      setCartDrawerOpen(false);
      setTrackedOrderId(placed.order_id);
      setRightTab("track");
      const [cartRes, ordRes, sugRes] = await Promise.all([
        fetchCart(token),
        fetchOrders(token),
        fetchSuggestions(token),
      ]);
      setCart(cartRes);
      setOrders(ordRes.orders);
      setSuggestions(sugRes);
      if (activeView !== "genie") {
        setActiveView("orders");
      }
      showToast(`Order ${placed.order_id} placed!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Order placement blocked", "error");
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!token) return;
    setCancellingOrder(true);
    try {
      await cancelOrderApi(token, orderId, "Cancelled by user");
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

  const handleReorderItems = async (
    items: Array<{ dish_id: string; quantity: number; name: string }>,
    restaurantName: string,
  ) => {
    if (!token || items.length === 0) return;
    try {
      let latestCart: CartSnapshot | null = null;
      for (let i = 0; i < items.length; i += 1) {
        latestCart = await addCartItemApi(token, {
          dish_id: items[i].dish_id,
          quantity: items[i].quantity,
          replace_cart: i === 0,
          mode: "increment",
        });
      }
      if (latestCart) {
        setCart(latestCart);
        setDirectPreview(null);
        setCartDrawerOpen(true);
        showToast(`Reordered ${restaurantName} into your cart!`);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not reorder (blocked by M5 guardrails)",
        "error",
      );
    }
  };

  const handleTrackOrder = (orderId: string) => {
    setTrackedOrderId(orderId);
    setRightTab("track");
    if (activeView === "genie") {
      setGenieMobileTab("cart");
    } else {
      setActiveView("orders");
    }
  };

  const handleOpenBrowseWithFilter = (opts: { q?: string; cuisine?: string }) => {
    setBrowseSeed((prev) => ({
      q: opts.q,
      cuisine: opts.cuisine,
      seq: prev.seq + 1,
    }));
    setActiveView("browse");
  };

  const handleAskGenie = (prompt?: string) => {
    setActiveView("genie");
    if (prompt) {
      void handleSendMessage(prompt);
    }
  };

  const handleCartButtonClick = () => {
    if (activeView === "genie") {
      setRightTab("cart");
      setGenieMobileTab("cart");
    } else {
      setCartDrawerOpen(true);
    }
  };

  const handleQuickCitySwitch = async (nextCity: City) => {
    if (!token) {
      void refreshDiscoverCatalog(null, nextCity);
      return;
    }
    if (user?.city === nextCity) return;
    try {
      const res = await updateProfileApi(token, { city: nextCity });
      setUser(res.user);
      const [cartRes, sugRes] = await Promise.all([fetchCart(token), fetchSuggestions(token)]);
      setCart(cartRes);
      setSuggestions(sugRes);
      setDirectPreview(null);
      void refreshDiscoverCatalog(token, nextCity);
      showToast(`Switched delivery city to ${nextCity}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not switch city", "error");
    }
  };

  const itemCount = cart?.items.reduce((sum, i) => sum + i.quantity, 0) ?? 0;
  const hasLiveOrder = orders.some(
    (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED",
  );

  const navItems: Array<{
    id: AppView;
    label: string;
    icon: typeof Home;
    badge?: boolean;
  }> = [
    { id: "discover", label: "Discover", icon: Home },
    { id: "browse", label: "Browse", icon: Compass },
    { id: "genie", label: "Genie AI", icon: Sparkles },
    { id: "orders", label: "Orders", icon: Bike, badge: hasLiveOrder },
    { id: "profile", label: "Profile", icon: User },
  ];

  return (
    <div className="min-h-[100dvh] flex flex-col bg-cream text-charcoal">
      {/* Unified Top Navigation Bar */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-orange-100/90 shadow-[0_2px_12px_-4px_rgba(28,25,23,0.06)] shrink-0">
        <div className="max-w-[1600px] mx-auto h-full px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setActiveView("discover")}
            className="flex items-center gap-2.5 shrink-0 text-left group"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-saffron-500 to-orange-600 shadow-glow flex items-center justify-center text-white group-hover:scale-105 transition-transform">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-base sm:text-lg font-extrabold tracking-tight text-charcoal">
                  Twiggy
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-saffron-100 text-saffron-700 text-[10px] font-extrabold uppercase tracking-wide">
                  Genie
                </span>
              </div>
              <div className="hidden sm:block text-[10px] font-semibold text-stone-400">
                AI Food Concierge
              </div>
            </div>
          </button>

          {/* Desktop Center Navigation */}
          <nav className="hidden md:flex items-center gap-1 p-1 rounded-2xl bg-cream border border-orange-100">
            {navItems.map((item) => {
              const active = activeView === item.id;
              const Icon = item.icon;
              const isGenie = item.id === "genie";
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`relative px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all ${
                    active
                      ? isGenie
                        ? "bg-gradient-to-r from-saffron-500 to-orange-500 text-white shadow-glow"
                        : "bg-white text-charcoal shadow-sm"
                      : isGenie
                        ? "text-saffron-700 hover:bg-saffron-100/70"
                        : "text-stone-600 hover:text-charcoal hover:bg-white/70"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                  {item.badge && (
                    <span
                      className={`w-2 h-2 rounded-full animate-pulse ${
                        active ? "bg-emerald-200" : "bg-fresh-600"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: City Switcher + Safety Shield + Live Cart */}
          <div className="flex items-center gap-2 shrink-0">
            <label
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-cream border border-orange-200/80 hover:border-saffron-300 text-charcoal text-[11px] font-extrabold transition-colors cursor-pointer"
              title="Switch delivery city across all 6 cities"
            >
              <MapPin className="w-3.5 h-3.5 text-saffron-500 shrink-0" />
              <select
                value={user?.city ?? "Bengaluru"}
                onChange={(e) => void handleQuickCitySwitch(e.target.value as City)}
                className="bg-transparent text-[11px] font-extrabold text-charcoal focus:outline-none cursor-pointer pr-0.5"
                aria-label="Select delivery city"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            {user && (
              <button
                type="button"
                onClick={() => setActiveView("profile")}
                className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-fresh-50 hover:bg-fresh-100 border border-fresh-100 text-fresh-800 text-[11px] font-extrabold transition-colors"
                title="Active M5 Safety Shield — Click to edit or switch Eval Persona"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-fresh-600" />
                <span>{user.diet.toUpperCase()}</span>
                {user.allergens.length > 0 && (
                  <>
                    <span className="text-fresh-600/60">·</span>
                    <span>-{user.allergens.length} allergen{user.allergens.length === 1 ? "" : "s"}</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleCartButtonClick}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-charcoal hover:bg-stone-800 text-white text-xs font-extrabold shadow-soft transition-all"
            >
              <ShoppingBag className="w-4 h-4 text-saffron-400" />
              <span className="hidden sm:inline">Cart</span>
              {itemCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-saffron-500 text-white text-[10px] leading-none font-extrabold">
                  {itemCount}
                </span>
              )}
              {cart && !cart.empty && (
                <span className="hidden sm:inline text-saffron-200 font-bold">
                  ₹{cart.total}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 flex flex-col pb-16 md:pb-0">
        {activeView === "discover" && (
          <div className="flex-1 overflow-y-auto">
            <DiscoverView
              token={token}
              user={user}
              healthCounts={healthCounts}
              suggestions={suggestions}
              restaurants={discoverRestaurants}
              loadingCatalog={loadingCatalog}
              onSelectRestaurant={(id, dishId) => {
                setOpenMenuRestId(id);
                setFocusDishId(dishId);
              }}
              onOpenBrowseWithFilter={handleOpenBrowseWithFilter}
              onAskGenie={handleAskGenie}
              onQuickAddDish={handleQuickAddDish}
              onReorderUsual={(u) => handleReorderItems(u.items, u.restaurant_name)}
              onOpenProfile={() => setActiveView("profile")}
            />
          </div>
        )}

        {activeView === "browse" && (
          <div className="flex-1 overflow-y-auto">
            <BrowseView
              key={browseSeed.seq}
              token={token}
              user={user}
              initialQuery={browseSeed.q}
              initialCuisine={browseSeed.cuisine}
              onSelectRestaurant={(id, dishId) => {
                setOpenMenuRestId(id);
                setFocusDishId(dishId);
              }}
              onAskGenie={handleAskGenie}
            />
          </div>
        )}

        {activeView === "genie" && (
          <div className="flex-1 min-h-0 flex flex-col h-[calc(100dvh-4rem-4rem)] md:h-[calc(100dvh-4rem)] overflow-hidden">
            {/* Mobile Genie Sub-tabs */}
            <div className="lg:hidden grid grid-cols-3 bg-white border-b border-orange-100 shrink-0">
              <button
                type="button"
                onClick={() => setGenieMobileTab("profile")}
                className={`py-2 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 border-b-2 transition-colors ${
                  genieMobileTab === "profile"
                    ? "border-saffron-500 text-saffron-600"
                    : "border-transparent text-stone-500"
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Shields &amp; Eval
              </button>
              <button
                type="button"
                onClick={() => setGenieMobileTab("chat")}
                className={`py-2 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 border-b-2 transition-colors ${
                  genieMobileTab === "chat"
                    ? "border-saffron-500 text-saffron-600"
                    : "border-transparent text-stone-500"
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Chat
              </button>
              <button
                type="button"
                onClick={() => setGenieMobileTab("cart")}
                className={`py-2 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 border-b-2 transition-colors ${
                  genieMobileTab === "cart"
                    ? "border-saffron-500 text-saffron-600"
                    : "border-transparent text-stone-500"
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Cart/Track
              </button>
            </div>

            <div className="flex-1 min-h-0 lg:grid lg:grid-cols-[290px_minmax(0,1fr)_360px] overflow-hidden">
              <div
                className={`h-full min-h-0 ${
                  genieMobileTab === "profile" ? "block" : "hidden"
                } lg:block`}
              >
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

              <div
                className={`h-full min-h-0 ${
                  genieMobileTab === "chat" ? "block" : "hidden"
                } lg:block`}
              >
                <ChatHub
                  user={user}
                  sessionTitle={activeSessionTitle}
                  messages={messages}
                  suggestions={suggestions}
                  isSending={isSending}
                  runtime={runtime}
                  orders={orders}
                  trackedOrder={trackedOrder}
                  sseConnected={sseConnected}
                  onSendMessage={handleSendMessage}
                  onNewChat={handleNewChat}
                  onTrackOrder={handleTrackOrder}
                  onSelectRestaurant={(id, dishId) => {
                    setOpenMenuRestId(id);
                    setFocusDishId(dishId);
                  }}
                  onQuickAddDish={handleQuickAddDish}
                />
              </div>

              <div
                className={`h-full min-h-0 ${
                  genieMobileTab === "cart" ? "block" : "hidden"
                } lg:block`}
              >
                <RightPanel
                  activeTab={rightTab}
                  onTabChange={setRightTab}
                  user={user}
                  cart={cart}
                  cartBusyDishId={cartBusyDishId}
                  preview={directPreview}
                  previewBusy={previewBusy}
                  placingOrder={placingOrder}
                  orders={orders}
                  trackedOrder={trackedOrder}
                  sseConnected={sseConnected}
                  cancellingOrder={cancellingOrder}
                  onUpdateCartQty={handleUpdateCartQty}
                  onClearCart={handleClearCart}
                  onRequestDirectPreview={handleRequestDirectPreview}
                  onConfirmDirectOrder={handleConfirmDirectOrder}
                  onCancelPreview={() => setDirectPreview(null)}
                  onRequestPreviewInChat={() =>
                    handleSendMessage("Please preview my cart and total so I can confirm.")
                  }
                  onSelectOrder={handleTrackOrder}
                  onCancelOrder={handleCancelOrder}
                />
              </div>
            </div>
          </div>
        )}

        {activeView === "orders" && (
          <div className="flex-1 overflow-y-auto">
            <OrderTrackingView
              orders={orders}
              trackedOrder={trackedOrder}
              sseConnected={sseConnected}
              cancellingOrder={cancellingOrder}
              onSelectOrder={handleTrackOrder}
              onCancelOrder={handleCancelOrder}
              onReorderOrder={(o) => handleReorderItems(o.items, o.restaurant.name)}
              onBrowseFood={() => setActiveView("browse")}
            />
          </div>
        )}

        {activeView === "profile" && (
          <div className="flex-1 overflow-y-auto">
            <ProfileView
              user={user}
              orders={orders}
              guardrailLogs={guardrailLogs}
              switchingProfile={switchingProfile}
              savingProfile={savingProfile}
              onSaveProfile={handleSaveProfile}
              onSwitchEvalProfile={handleSwitchEvalProfile}
              onOpenAuth={() => setAuthOpen(true)}
              onReorderOrder={(o) => handleReorderItems(o.items, o.restaurant.name)}
              onTrackOrder={handleTrackOrder}
            />
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 grid grid-cols-5 border-t border-orange-100 bg-white/95 backdrop-blur-md">
        {navItems.map((item) => {
          const active = activeView === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-extrabold transition-colors ${
                active ? "text-saffron-600" : "text-stone-500"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label.replace(" AI", "")}</span>
              {item.badge && (
                <span className="absolute top-2.5 right-[28%] w-2 h-2 rounded-full bg-fresh-600 animate-pulse" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Floating Mini-Cart Bar on Storefront Views */}
      {(activeView === "discover" || activeView === "browse") &&
        itemCount > 0 &&
        cart &&
        !cart.empty &&
        !openMenuRestId &&
        !cartDrawerOpen && (
          <div className="fixed bottom-[4.6rem] md:bottom-5 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-2rem)] max-w-md animate-fade-in-up">
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="w-full px-4 py-3 rounded-2xl bg-fresh-600 hover:bg-fresh-700 text-white shadow-xl shadow-fresh-600/25 flex items-center justify-between gap-3 transition-all active:scale-[0.99]"
            >
              <div className="text-left min-w-0">
                <div className="text-xs font-extrabold leading-tight">
                  {itemCount} item{itemCount === 1 ? "" : "s"} · ₹{cart.total.toLocaleString("en-IN")}
                </div>
                <div className="text-[10.5px] text-emerald-100 truncate">
                  {cart.restaurant?.name ?? "Live Cart"} · {cart.eta_minutes} min ETA
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold bg-white/15 px-3 py-1.5 rounded-xl shrink-0">
                <ShoppingBag className="w-3.5 h-3.5" />
                View Cart →
              </span>
            </button>
          </div>
        )}

      {/* Global Menu & Dish Detail Drawer */}
      <RestaurantMenuDrawer
        restaurantId={openMenuRestId}
        focusDishId={focusDishId}
        token={token}
        user={user}
        cart={cart}
        onClose={() => {
          setOpenMenuRestId(null);
          setFocusDishId(undefined);
        }}
        onOpenCart={() => setCartDrawerOpen(true)}
        onCartUpdated={(updated) => {
          setCart(updated);
          setDirectPreview(null);
        }}
        onNotify={showToast}
      />

      {/* Global Slide-Over Live Cart Drawer */}
      <CartDrawer
        open={cartDrawerOpen}
        onClose={() => setCartDrawerOpen(false)}
        user={user}
        cart={cart}
        cartBusyDishId={cartBusyDishId}
        preview={directPreview}
        previewBusy={previewBusy}
        placingOrder={placingOrder}
        onUpdateCartQty={handleUpdateCartQty}
        onClearCart={handleClearCart}
        onRequestDirectPreview={handleRequestDirectPreview}
        onConfirmDirectOrder={handleConfirmDirectOrder}
        onCancelPreview={() => setDirectPreview(null)}
        onRequestPreviewInChat={() =>
          handleSendMessage("Please preview my cart and total so I can confirm.")
        }
        onExploreDishes={() => setActiveView("browse")}
      />

      {/* Auth Modal */}
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-full shadow-xl border text-xs font-extrabold flex items-center gap-2 animate-fade-in-up max-w-[92vw] ${
            toast.tone === "error"
              ? "bg-rose-900 text-white border-rose-700"
              : "bg-charcoal text-white border-stone-700"
          }`}
        >
          {toast.tone === "error" ? (
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-saffron-400 shrink-0" />
          )}
          <span className="truncate">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-stone-400 hover:text-white ml-1 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
