"use client";

import type { VegType } from "@/lib/types";

export function VegIndicator({
  vegType,
  jainFriendly = false,
  size = "sm",
}: {
  vegType: VegType;
  jainFriendly?: boolean;
  size?: "xs" | "sm";
}) {
  const box = size === "xs" ? "w-3.5 h-3.5" : "w-4 h-4";
  const dot = size === "xs" ? "w-1.5 h-1.5" : "w-2 h-2";

  const colorClasses =
    vegType === "veg"
      ? "border-emerald-600 text-emerald-600"
      : vegType === "egg"
        ? "border-amber-500 text-amber-500"
        : "border-rose-600 text-rose-600";

  const dotColor =
    vegType === "veg"
      ? "bg-emerald-600"
      : vegType === "egg"
        ? "bg-amber-500"
        : "bg-rose-600";

  const label =
    vegType === "veg"
      ? jainFriendly
        ? "Jain-friendly vegetarian"
        : "Vegetarian"
      : vegType === "egg"
        ? "Contains egg"
        : "Non-vegetarian";

  return (
    <span className="inline-flex items-center gap-1 shrink-0" title={label} aria-label={label}>
      <span
        className={`${box} rounded-[4px] border-[1.5px] inline-flex items-center justify-center bg-white ${colorClasses}`}
      >
        <span className={`${dot} rounded-full ${dotColor}`} />
      </span>
      {jainFriendly && (
        <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200 leading-none">
          Jain
        </span>
      )}
    </span>
  );
}

export function SpiceIndicator({ level }: { level: number }) {
  if (level <= 0) {
    return (
      <span className="text-[10px] font-medium text-stone-400" title="Spice level 0/5 (Not spicy)">
        Mild
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-orange-600"
      title={`Spice level ${level}/5`}
    >
      {"🌶".repeat(Math.min(3, Math.ceil(level / 2)))}
      <span className="text-stone-500 font-medium">{level}/5</span>
    </span>
  );
}
