"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import type { ToolTraceEntry } from "@/lib/types";

const TOOL_STYLES: Record<string, { badge: string; border: string; label: string }> = {
  search_restaurants: {
    badge: "bg-sky-50 text-sky-700 border-sky-200",
    border: "border-sky-100",
    label: "search_restaurants",
  },
  get_menu: {
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
    border: "border-indigo-100",
    label: "get_menu",
  },
  add_to_cart: {
    badge: "bg-saffron-50 text-saffron-700 border-saffron-200",
    border: "border-saffron-100",
    label: "add_to_cart",
  },
  view_cart: {
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    border: "border-amber-100",
    label: "view_cart",
  },
  preview_order: {
    badge: "bg-violet-50 text-violet-700 border-violet-200",
    border: "border-violet-100",
    label: "preview_order",
  },
  place_order: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    border: "border-emerald-100",
    label: "place_order",
  },
  track_order: {
    badge: "bg-teal-50 text-teal-700 border-teal-200",
    border: "border-teal-100",
    label: "track_order",
  },
  cancel_order: {
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    border: "border-rose-100",
    label: "cancel_order",
  },
};

export function ToolTraceCard({ trace }: { trace: ToolTraceEntry }) {
  const [expanded, setExpanded] = useState(trace.guardrail_blocked || trace.security_flags.length > 0);
  const style = TOOL_STYLES[trace.name] ?? {
    badge: "bg-stone-100 text-stone-700 border-stone-200",
    border: "border-stone-200",
    label: trace.name,
  };

  return (
    <div
      className={`rounded-xl border text-xs transition-all overflow-hidden ${
        trace.guardrail_blocked
          ? "border-rose-200 bg-rose-50/40"
          : trace.security_flags.length > 0
            ? "border-amber-200 bg-amber-50/40"
            : `bg-white ${style.border}`
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-stone-50/70 transition-colors text-left"
      >
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-stone-400 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
          )}

          <span
            className={`inline-flex items-center gap-1 font-mono font-semibold text-[11px] px-2 py-0.5 rounded-md border ${style.badge}`}
          >
            <Wrench className="w-3 h-3" />
            {style.label}
          </span>

          {trace.guardrail_blocked ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 font-semibold text-[10px]">
              <ShieldAlert className="w-3 h-3" />
              Guardrail Blocked: {trace.blocked_code}
            </span>
          ) : trace.is_error ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-[10px]">
              <AlertTriangle className="w-3 h-3" />
              Error{trace.blocked_code ? `: ${trace.blocked_code}` : ""}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              OK
            </span>
          )}

          {trace.security_flags.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-semibold text-[10px]">
              <ShieldCheck className="w-3 h-3" />
              Injection Neutralized ({trace.security_flags.length})
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-stone-500 shrink-0 bg-stone-100/80 px-1.5 py-0.5 rounded">
          <Clock className="w-2.5 h-2.5" />
          {trace.latency_ms} ms
        </span>
      </button>

      {expanded && (
        <div className="border-t border-stone-200/70 bg-stone-50/70 px-3 py-2.5 space-y-2">
          {trace.guardrail_blocked && trace.blocked_message && (
            <div className="text-[11px] font-medium text-rose-800 bg-rose-100/70 border border-rose-200 rounded-lg px-2.5 py-1.5">
              {trace.blocked_message}
            </div>
          )}

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1">
              Input Arguments
            </div>
            <pre className="font-mono text-[10.5px] leading-relaxed bg-white border border-stone-200 rounded-lg p-2 overflow-x-auto max-h-40 text-stone-700">
              {JSON.stringify(trace.arguments, null, 2)}
            </pre>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1">
              MCP Output
            </div>
            <pre className="font-mono text-[10.5px] leading-relaxed bg-white border border-stone-200 rounded-lg p-2 overflow-x-auto max-h-56 text-stone-700">
              {JSON.stringify(trace.output, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
