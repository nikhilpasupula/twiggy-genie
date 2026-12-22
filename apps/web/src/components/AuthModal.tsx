"use client";

import { useState } from "react";
import { Loader2, Sparkles, X } from "lucide-react";
import { login, signup } from "@/lib/api";
import { ALLERGENS, CITIES, DIETS, type City, type Diet, type UserProfile } from "@/lib/types";

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
}: {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, user: UserProfile) => void;
}) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("100 Feet Rd, Indiranagar, Bengaluru");
  const [city, setCity] = useState<City>("Bengaluru");
  const [diet, setDiet] = useState<Diet>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState("500");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "login") {
        const res = await login(email, password);
        onAuthenticated(res.token, res.user);
      } else {
        const parsedBudget = budget.trim() ? Number.parseInt(budget, 10) : null;
        const res = await signup({
          email,
          password,
          name: name.trim() || "Guest",
          address: address.trim(),
          city,
          diet,
          allergens,
          budget: parsedBudget && parsedBudget > 0 ? parsedBudget : null,
        });
        onAuthenticated(res.token, res.user);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-orange-100 overflow-hidden animate-fade-in-up">
        <div className="px-5 py-4 border-b border-orange-100 bg-cream/60 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-saffron-500 to-orange-600 text-white flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-charcoal">
                {mode === "login" ? "Sign in to Twiggy Genie" : "Create your Twiggy account"}
              </h2>
              <p className="text-[11px] text-stone-500">
                Save your M5 diet guardrails, allergens &amp; orders.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-orange-100 flex items-center justify-center text-stone-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode toggle */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-orange-100/70">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`py-2 text-xs font-extrabold rounded-lg transition-all ${
                mode === "login" ? "bg-white text-charcoal shadow-sm" : "text-stone-500"
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={`py-2 text-xs font-extrabold rounded-lg transition-all ${
                mode === "signup" ? "bg-white text-charcoal shadow-sm" : "text-stone-500"
              }`}
            >
              Sign Up
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {error}
            </div>
          )}

          {mode === "signup" && (
            <div>
              <label className="block text-[11px] font-bold text-stone-600 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Mehta"
                className="w-full px-3 py-2 text-sm rounded-xl border border-orange-200 bg-cream/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-saffron-500/30 focus:border-saffron-500"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-stone-600 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3 py-2 text-sm rounded-xl border border-orange-200 bg-cream/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-saffron-500/30 focus:border-saffron-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-stone-600 mb-1">Password</label>
            <input
              type="password"
              required
              minLength={mode === "signup" ? 6 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 text-sm rounded-xl border border-orange-200 bg-cream/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-saffron-500/30 focus:border-saffron-500"
            />
          </div>

          {mode === "signup" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-stone-600 mb-1">City</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value as City)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-orange-200 bg-white focus:outline-none focus:ring-2 focus:ring-saffron-500/30"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-stone-600 mb-1">
                    Soft Budget (₹)
                  </label>
                  <input
                    type="number"
                    min={50}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="500"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-orange-200 bg-cream/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-saffron-500/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-600 mb-1">
                  Delivery Address
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-orange-200 bg-cream/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-saffron-500/30"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-600 mb-1.5">Diet</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {DIETS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDiet(d)}
                      className={`py-1.5 text-[11px] font-extrabold rounded-xl border capitalize transition-all ${
                        diet === d
                          ? "bg-saffron-500 text-white border-saffron-500"
                          : "bg-cream/50 text-stone-600 border-orange-100 hover:bg-cream"
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-600 mb-1.5">
                  Blocked Allergens
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGENS.map((a) => {
                    const active = allergens.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleAllergen(a)}
                        className={`px-2.5 py-1 text-[11px] font-bold rounded-full border transition-all capitalize ${
                          active
                            ? "bg-rose-600 text-white border-rose-600"
                            : "bg-cream/50 text-stone-600 border-orange-100 hover:bg-orange-100/60"
                        }`}
                      >
                        {a.replace("_", " ")}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white font-extrabold text-sm shadow-glow flex items-center justify-center gap-2 transition-all disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === "login" ? "Log In" : "Create Account"}
          </button>
        </form>
      </div>
    </div>
  );
}
