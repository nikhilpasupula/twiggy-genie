"use client";

import type { VegType } from "@/lib/types";

export function VegIndicator({
  vegType,
  jainFriendly = false,
  size = "sm",
  showLabel = false,
}: {
  vegType: VegType;
  jainFriendly?: boolean;
  size?: "xs" | "sm" | "md";
  showLabel?: boolean;
}) {
  const box =
    size === "xs" ? "w-3.5 h-3.5" : size === "md" ? "w-5 h-5" : "w-4 h-4";
  const dot =
    size === "xs" ? "w-1.5 h-1.5" : size === "md" ? "w-2.5 h-2.5" : "w-2 h-2";

  const colorClasses =
    vegType === "veg"
      ? "border-fresh-600 text-fresh-600"
      : vegType === "egg"
        ? "border-amber-500 text-amber-500"
        : "border-rose-600 text-rose-600";

  const dotColor =
    vegType === "veg"
      ? "bg-fresh-600"
      : vegType === "egg"
        ? "bg-amber-500"
        : "bg-rose-600";

  const label =
    vegType === "veg"
      ? jainFriendly
        ? "Jain Veg"
        : "Veg"
      : vegType === "egg"
        ? "Egg"
        : "Non-Veg";

  return (
    <span className="inline-flex items-center gap-1.5 shrink-0" title={label} aria-label={label}>
      <span
        className={`${box} rounded-[4px] border-[1.5px] inline-flex items-center justify-center bg-white ${colorClasses}`}
      >
        <span className={`${dot} rounded-full ${dotColor}`} />
      </span>
      {showLabel && (
        <span className="text-[11px] font-bold text-stone-700">{label}</span>
      )}
      {jainFriendly && (
        <span className="text-[9.5px] font-extrabold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200 leading-none">
          Jain
        </span>
      )}
    </span>
  );
}

export function SpiceIndicator({ level }: { level: number }) {
  const clamped = Math.max(0, Math.min(5, Math.round(level)));
  if (clamped <= 0) {
    return (
      <span
        className="inline-flex items-center gap-1 text-[10px] font-semibold text-stone-400"
        title="Spice level 0/5 (Mild)"
      >
        Mild (0/5)
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 text-[10px] font-bold text-orange-600"
      title={`Spice level ${clamped}/5`}
    >
      <span className="inline-flex items-center gap-0.5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <span
            key={idx}
            className={`w-1.5 h-1.5 rounded-full ${
              idx < clamped
                ? clamped >= 4
                  ? "bg-rose-500"
                  : clamped >= 2
                    ? "bg-saffron-500"
                    : "bg-amber-400"
                : "bg-stone-200"
            }`}
          />
        ))}
      </span>
      <span className="text-stone-500 font-semibold">{clamped}/5</span>
    </span>
  );
}

export function SpiceMeter({ level }: { level: number }) {
  const clamped = Math.max(0, Math.min(5, Math.round(level)));
  const descriptor =
    clamped === 0
      ? "No heat · Mild"
      : clamped === 1
        ? "Gentle warmth"
        : clamped === 2
          ? "Medium-mild"
          : clamped === 3
            ? "Classic spiced"
            : clamped === 4
              ? "Fiery · Hot"
              : "Extra fiery";

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold text-stone-700">Spice Level</span>
        <span className="font-bold text-saffron-700">
          {clamped}/5 · {descriptor}
        </span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {Array.from({ length: 5 }).map((_, idx) => {
          const active = idx < clamped;
          const color =
            idx <= 1
              ? "bg-amber-400"
              : idx <= 2
                ? "bg-saffron-500"
                : idx === 3
                  ? "bg-orange-600"
                  : "bg-rose-600";
          return (
            <div
              key={idx}
              className={`h-2 rounded-full transition-all ${active ? color : "bg-stone-200"}`}
            />
          );
        })}
      </div>
    </div>
  );
}
