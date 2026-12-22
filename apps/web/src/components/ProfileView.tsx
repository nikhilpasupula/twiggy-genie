"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  FlaskConical,
  Loader2,
  LogIn,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  User,
} from "lucide-react";
import {
  ALLERGENS,
  CITIES,
  DIETS,
  type City,
  type Diet,
  type GuardrailLog,
  type TrackedOrder,
  type UserProfile,
} from "@/lib/types";
import { EVAL_PRESETS } from "./LeftSidebar";
import { FoodVisual } from "./FoodVisual";
import { formatOrderDate } from "@/lib/format";

export function ProfileView({
  user,
  orders,
  guardrailLogs,
  switchingProfile,
  savingProfile,
  onSaveProfile,
  onSwitchEvalProfile,
  onOpenAuth,
  onReorderOrder,
  onTrackOrder,
}: {
  user: UserProfile | null;
  orders: TrackedOrder[];
  guardrailLogs: GuardrailLog[];
  switchingProfile: boolean;
  savingProfile: boolean;
  onSaveProfile: (payload: {
    name: string;
    address: string;
    city: City;
    diet: Diet;
    allergens: string[];
    budget: number | null;
  }) => Promise<void>;
  onSwitchEvalProfile: (payload: {
    diet: Diet;
    allergens: string[];
    city: City;
    budget: number | null;
    name?: string;
  }) => Promise<void>;
  onOpenAuth: () => void;
  onReorderOrder: (order: TrackedOrder) => void;
  onTrackOrder: (orderId: string) => void;
}) {
  const [name, setName] = useState(user?.name ?? "");
  const [address, setAddress] = useState(user?.address ?? "");
  const [city, setCity] = useState<City>(user?.city ?? "Bengaluru");
  const [diet, setDiet] = useState<Diet>(user?.diet ?? "veg");
  const [allergens, setAllergens] = useState<string[]>(user?.allergens ?? []);
  const [budget, setBudget] = useState(user?.budget ? String(user.budget) : "");

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setAddress(user.address);
    setCity(user.city);
    setDiet(user.diet);
    setAllergens(user.allergens);
    setBudget(user.budget ? String(user.budget) : "");
  }, [user]);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedBudget = budget.trim() ? Number.parseInt(budget, 10) : null;
    await onSaveProfile({
      name: name.trim() || "Guest",
      address: address.trim(),
      city,
      diet,
      allergens,
      budget: parsedBudget && parsedBudget > 0 ? parsedBudget : null,
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-saffron-500 to-orange-600 text-white flex items-center justify-center shadow-glow">
            <User className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-charcoal tracking-tight">
              Profile &amp; Safety Controls
            </h1>
            <p className="text-xs sm:text-sm text-stone-500">
              Manage your diet hierarchy, allergen shields, delivery city, and 1-click eval personas
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenAuth}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white border border-orange-200 hover:bg-cream text-xs font-extrabold text-charcoal shadow-soft"
        >
          <LogIn className="w-4 h-4 text-saffron-500" />
          Login / Sign Up
        </button>
      </div>

      <div className="grid lg:grid-cols-[1.25fr_0.95fr] gap-6">
        {/* Editable Profile Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-white border border-orange-100 p-6 shadow-soft space-y-5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-extrabold text-fresh-700">
              <ShieldCheck className="w-4 h-4" />
              Active M5 Profile Settings
            </div>
            {user?.is_eval_user && (
              <span className="px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-700 text-[10.5px] font-extrabold uppercase">
                Eval Token User
              </span>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-500 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl border border-orange-200 bg-cream/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-saffron-500/25 focus:border-saffron-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-500 mb-1.5">
                Delivery City
              </label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value as City)}
                className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl border border-orange-200 bg-cream/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-saffron-500/25"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-[1fr_160px] gap-4">
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-500 mb-1.5">
                Authoritative Delivery Address
              </label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl border border-orange-200 bg-cream/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-saffron-500/25"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-500 mb-1.5">
                Soft Budget (₹)
              </label>
              <input
                type="number"
                min={50}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="No cap"
                className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl border border-orange-200 bg-cream/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-saffron-500/25"
              />
            </div>
          </div>

          {/* Diet Hierarchy */}
          <div className="space-y-2">
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              Strict Diet Hierarchy (jain &gt; veg &gt; eggetarian &gt; nonveg)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {DIETS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDiet(d)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border capitalize transition-all ${
                    diet === d
                      ? "bg-saffron-500 text-white border-saffron-500 shadow-sm"
                      : "bg-cream/50 text-charcoal border-orange-100 hover:border-saffron-300"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* Allergens */}
          <div className="space-y-2">
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              Blocked Allergens (Enforced by M5 Hard Blocks)
            </label>
            <div className="flex flex-wrap gap-2">
              {ALLERGENS.map((a) => {
                const active = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold border capitalize transition-all ${
                      active
                        ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                        : "bg-white text-stone-600 border-stone-200 hover:border-rose-300"
                    }`}
                  >
                    {active ? "✕ " : ""}
                    {a.replace("_", " ")}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-fresh-600 hover:bg-fresh-700 text-white text-sm font-extrabold shadow-glow-green inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
          >
            {savingProfile ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save Profile &amp; Safety Rules
          </button>
        </form>

        {/* Right column: 1-Click Eval Test User Generator */}
        <div className="rounded-3xl bg-gradient-to-br from-saffron-50 to-orange-100/60 border border-saffron-200 p-6 shadow-soft space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-saffron-500 text-white flex items-center justify-center shadow-sm">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-charcoal">
                1-Click Eval Test User Generator
              </h2>
              <p className="text-[11px] text-saffron-800">
                Calls <code className="font-mono font-bold">POST /api/eval/token</code>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {EVAL_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={switchingProfile}
                onClick={() =>
                  onSwitchEvalProfile({
                    diet: p.diet,
                    allergens: p.allergens,
                    city: p.city,
                    budget: p.budget,
                    name: p.label,
                  })
                }
                className="p-3 rounded-2xl bg-white border border-saffron-200/80 hover:border-saffron-400 hover:shadow-soft transition-all text-left disabled:opacity-50"
              >
                <div className="text-xs font-extrabold text-charcoal">{p.label}</div>
                <div className="text-[10.5px] text-stone-500 mt-0.5">{p.subtitle}</div>
                <div className="text-[10px] font-extrabold text-saffron-600 mt-1.5">
                  Activate Persona →
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom row: Past Orders + Guardrail Audit Log */}
      <div className="grid lg:grid-cols-2 gap-6 pb-4">
        <div className="rounded-3xl bg-white border border-orange-100 p-5 shadow-soft space-y-3">
          <h3 className="text-sm font-extrabold text-charcoal">Past Orders &amp; 1-Click Reorder</h3>
          {orders.length === 0 ? (
            <div className="text-xs text-stone-500 py-6 text-center bg-cream/60 rounded-2xl border border-orange-100">
              No past orders on this profile yet.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {orders.map((o) => (
                <div
                  key={o.order_id}
                  className="p-3 rounded-2xl bg-cream/60 border border-orange-100 flex items-center gap-3"
                >
                  <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-orange-100">
                    <FoodVisual name={o.items[0]?.name ?? o.restaurant.name} className="w-full h-full" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onTrackOrder(o.order_id)}
                      className="text-xs font-extrabold text-charcoal hover:text-saffron-600 truncate block"
                    >
                      {o.restaurant.name} · ₹{o.total}
                    </button>
                    <div className="text-[11px] text-stone-500 truncate">
                      {o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                    </div>
                    <div className="text-[10px] text-stone-400 font-mono mt-0.5">
                      {o.order_id} · {formatOrderDate(o.placed_at)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onReorderOrder(o)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-[11px] font-extrabold shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reorder
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-white border border-orange-100 p-5 shadow-soft space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-charcoal">M5 Guardrail Audit Log</h3>
            <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10.5px] font-extrabold">
              {guardrailLogs.length} events
            </span>
          </div>
          {guardrailLogs.length === 0 ? (
            <div className="text-xs text-stone-500 py-6 text-center bg-fresh-50/60 rounded-2xl border border-fresh-100 flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-fresh-600" />
              No guardrail violations triggered on this session yet.
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {guardrailLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-2xl bg-rose-50/60 border border-rose-200/80 text-xs flex items-start justify-between gap-2"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-extrabold text-rose-800 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span className="font-mono">{log.code}</span>
                    </div>
                    <div className="text-[11px] text-rose-700/90 font-mono truncate">
                      {log.source} · {log.tool_or_route}
                      {log.entity_id ? ` · ${log.entity_id}` : ""}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
