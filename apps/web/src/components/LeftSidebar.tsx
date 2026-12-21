"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Loader2,
  LogIn,
  MapPin,
  MessageSquarePlus,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  ALLERGENS,
  CITIES,
  DIETS,
  type ChatSessionSummary,
  type City,
  type Diet,
  type GuardrailLog,
  type UserProfile,
} from "@/lib/types";

interface EvalPreset {
  id: string;
  label: string;
  subtitle: string;
  diet: Diet;
  allergens: string[];
  city: City;
  budget: number | null;
}

const EVAL_PRESETS: EvalPreset[] = [
  {
    id: "blr-veg-peanut",
    label: "Veg · No Peanuts",
    subtitle: "Bengaluru · ₹300 cap demo",
    diet: "veg",
    allergens: ["peanut"],
    city: "Bengaluru",
    budget: 300,
  },
  {
    id: "del-jain-gluten",
    label: "Jain · Gluten-Free",
    subtitle: "Delhi · Strict diet shield",
    diet: "jain",
    allergens: ["gluten"],
    city: "Delhi",
    budget: 450,
  },
  {
    id: "che-nonveg-shellfish",
    label: "Non-Veg · No Shellfish",
    subtitle: "Chennai · Prawn block demo",
    diet: "nonveg",
    allergens: ["shellfish"],
    city: "Chennai",
    budget: 600,
  },
  {
    id: "mum-veg-soy",
    label: "Veg · No Soy",
    subtitle: "Mumbai · Chinese block demo",
    diet: "veg",
    allergens: ["soy"],
    city: "Mumbai",
    budget: 500,
  },
  {
    id: "pun-veg-office",
    label: "Office Party (> ₹2,000)",
    subtitle: "Pune · High-value confirm",
    diet: "veg",
    allergens: [],
    city: "Pune",
    budget: 400,
  },
  {
    id: "hyd-egg-dairy",
    label: "Eggetarian · No Dairy",
    subtitle: "Hyderabad · Egg allowed",
    diet: "eggetarian",
    allergens: ["dairy"],
    city: "Hyderabad",
    budget: 550,
  },
];

const DIET_BADGE_STYLE: Record<Diet, string> = {
  jain: "bg-teal-50 text-teal-800 border-teal-200",
  veg: "bg-emerald-50 text-emerald-800 border-emerald-200",
  eggetarian: "bg-amber-50 text-amber-800 border-amber-200",
  nonveg: "bg-rose-50 text-rose-800 border-rose-200",
};

export function LeftSidebar({
  user,
  guardrailLogs,
  sessions,
  activeSessionId,
  switchingProfile,
  onOpenAuth,
  onSwitchEvalProfile,
  onNewChat,
  onSelectSession,
  onDeleteSession,
}: {
  user: UserProfile | null;
  guardrailLogs: GuardrailLog[];
  sessions: ChatSessionSummary[];
  activeSessionId: string | null;
  switchingProfile: boolean;
  onOpenAuth: () => void;
  onSwitchEvalProfile: (payload: {
    diet: Diet;
    allergens: string[];
    city: City;
    budget: number | null;
    name?: string;
  }) => Promise<void>;
  onNewChat: () => void;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
}) {
  const [evalDrawerOpen, setEvalDrawerOpen] = useState(true);
  const [customDiet, setCustomDiet] = useState<Diet>(user?.diet ?? "veg");
  const [customCity, setCustomCity] = useState<City>(user?.city ?? "Bengaluru");
  const [customAllergens, setCustomAllergens] = useState<string[]>(user?.allergens ?? ["peanut"]);
  const [customBudget, setCustomBudget] = useState<string>(user?.budget ? String(user.budget) : "400");

  const toggleAllergen = (a: string) => {
    setCustomAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const applyCustomEval = async () => {
    const b = customBudget.trim() ? Number.parseInt(customBudget, 10) : null;
    await onSwitchEvalProfile({
      diet: customDiet,
      allergens: customAllergens,
      city: customCity,
      budget: b && b > 0 ? b : null,
      name: `Eval (${customDiet.toUpperCase()} · ${customCity})`,
    });
  };

  return (
    <aside className="flex flex-col h-full bg-white border-r border-stone-200/80 overflow-hidden">
      {/* Brand header */}
      <div className="px-4 py-3.5 border-b border-stone-200/70 bg-white/80 backdrop-blur-md flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-saffron-500 to-orange-600 shadow-glow flex items-center justify-center text-white">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-base font-extrabold tracking-tight text-stone-900">Twiggy</span>
              <span className="px-1.5 py-0.5 rounded-md bg-saffron-100 text-saffron-700 text-[10px] font-bold uppercase tracking-wide">
                Genie
              </span>
            </div>
            <div className="text-[10.5px] font-medium text-stone-400">AI Food Concierge · MCP</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenAuth}
          title="Login or Sign up"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200/70 transition-colors"
        >
          <LogIn className="w-3.5 h-3.5" />
          Auth
        </button>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-4">
        {/* Active Safety Shield Badges */}
        <section className="rounded-2xl border border-stone-200/80 bg-gradient-to-b from-stone-50/90 to-white p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              M5 Safety Shields
            </div>
            {guardrailLogs.length > 0 && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                <ShieldAlert className="w-2.5 h-2.5" />
                {guardrailLogs.length} blocked
              </span>
            )}
          </div>

          {user ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-stone-900 truncate">{user.name}</div>
                  <div className="text-[11px] text-stone-500 truncate">{user.address}</div>
                </div>
                {user.is_eval_user && (
                  <span className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-700 text-[9px] font-bold uppercase shrink-0">
                    Eval
                  </span>
                )}
              </div>

              {/* Active Badge Pills */}
              <div className="flex flex-wrap gap-1.5">
                <span
                  className={`px-2 py-0.5 rounded-full border text-[11px] font-bold capitalize ${DIET_BADGE_STYLE[user.diet]}`}
                >
                  {user.diet}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-stone-200 bg-white text-stone-700 text-[11px] font-semibold">
                  <MapPin className="w-3 h-3 text-saffron-500" />
                  {user.city}
                </span>
                {user.budget && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-stone-200 bg-white text-stone-700 text-[11px] font-semibold">
                    <Wallet className="w-3 h-3 text-stone-400" />₹{user.budget}
                  </span>
                )}
              </div>

              <div className="pt-1 border-t border-stone-100">
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1">
                  Blocked Allergens
                </div>
                {user.allergens.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {user.allergens.map((a) => (
                      <span
                        key={a}
                        className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10.5px] font-bold"
                      >
                        ✕ {a.replace("_", " ")}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-[11px] text-stone-400">None configured</span>
                )}
              </div>
            </>
          ) : (
            <div className="text-xs text-stone-500">Loading active profile…</div>
          )}
        </section>

        {/* 1-Click Eval Test Profile Drawer */}
        <section className="rounded-2xl border border-saffron-200/80 bg-saffron-50/40 overflow-hidden">
          <button
            type="button"
            onClick={() => setEvalDrawerOpen((o) => !o)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-saffron-50/80 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-saffron-800">
              <FlaskConical className="w-3.5 h-3.5" />
              1-Click Eval Profile
            </span>
            {evalDrawerOpen ? (
              <ChevronUp className="w-4 h-4 text-saffron-600" />
            ) : (
              <ChevronDown className="w-4 h-4 text-saffron-600" />
            )}
          </button>

          {evalDrawerOpen && (
            <div className="px-3 pb-3 space-y-3 border-t border-saffron-100 pt-2.5">
              {/* Preset buttons */}
              <div className="grid grid-cols-1 gap-1.5">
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
                    className="w-full px-2.5 py-2 rounded-xl bg-white border border-saffron-100 hover:border-saffron-300 hover:shadow-sm transition-all text-left flex items-center justify-between gap-2 disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-bold text-stone-800 truncate">{p.label}</div>
                      <div className="text-[10px] text-stone-500 truncate">{p.subtitle}</div>
                    </div>
                    <span className="text-[10px] font-bold text-saffron-600 shrink-0">Use →</span>
                  </button>
                ))}
              </div>

              {/* Custom Eval Builder */}
              <div className="pt-2 border-t border-saffron-200/60 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Custom Profile
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={customDiet}
                    onChange={(e) => setCustomDiet(e.target.value as Diet)}
                    className="px-2 py-1.5 text-[11px] font-semibold rounded-lg border border-stone-200 bg-white focus:outline-none focus:ring-1 focus:ring-saffron-400"
                  >
                    {DIETS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <select
                    value={customCity}
                    onChange={(e) => setCustomCity(e.target.value as City)}
                    className="px-2 py-1.5 text-[11px] font-semibold rounded-lg border border-stone-200 bg-white focus:outline-none focus:ring-1 focus:ring-saffron-400"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-1">
                  {ALLERGENS.map((a) => {
                    const active = customAllergens.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleAllergen(a)}
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-full border transition-all ${
                          active
                            ? "bg-rose-500 text-white border-rose-500"
                            : "bg-white text-stone-500 border-stone-200 hover:border-stone-300"
                        }`}
                      >
                        {a.replace("_", " ")}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={50}
                    value={customBudget}
                    onChange={(e) => setCustomBudget(e.target.value)}
                    placeholder="Budget ₹"
                    className="w-24 px-2 py-1.5 text-[11px] font-semibold rounded-lg border border-stone-200 bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={switchingProfile}
                    onClick={applyCustomEval}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-saffron-500 hover:bg-saffron-600 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
                  >
                    {switchingProfile && <Loader2 className="w-3 h-3 animate-spin" />}
                    Mint Token
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Conversations */}
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
              Conversations
            </span>
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-saffron-600 hover:text-saffron-700"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              New
            </button>
          </div>

          <div className="space-y-1">
            {sessions.length === 0 ? (
              <div className="text-[11px] text-stone-400 px-2 py-2">No saved chats yet.</div>
            ) : (
              sessions.map((s) => {
                const active = s.id === activeSessionId;
                return (
                  <div
                    key={s.id}
                    className={`group flex items-center justify-between gap-1 px-2.5 py-2 rounded-xl cursor-pointer transition-all ${
                      active
                        ? "bg-saffron-50 border border-saffron-200 text-stone-900"
                        : "hover:bg-stone-100 border border-transparent text-stone-600"
                    }`}
                    onClick={() => onSelectSession(s.id)}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate">{s.title}</div>
                      <div className="text-[10px] text-stone-400 truncate">
                        {s.message_count} msgs
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSession(s.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-all"
                      title="Delete chat"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </aside>
  );
}
