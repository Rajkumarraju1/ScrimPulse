"use client";

import { Clock, Crown, Sparkles, Zap } from "lucide-react";
import {
  DAILY_FREE_LIMIT_SECONDS,
  formatRemainingTime,
  type SubscriptionPlan,
} from "@/lib/subscription";

interface PlanStatusBadgeProps {
  effectivePlan: SubscriptionPlan;
  freeSecondsRemaining: number;
  dailyFreeStartedAt?: string | null;
  loading?: boolean;
  onUpgradeClick: () => void;
}

export function PlanStatusBadge({
  effectivePlan,
  freeSecondsRemaining,
  dailyFreeStartedAt = null,
  loading = false,
  onUpgradeClick,
}: PlanStatusBadgeProps) {
  if (loading) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-1.5 text-xs text-zinc-400">
        Checking plan…
      </span>
    );
  }

  if (effectivePlan === "pro") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-300">
        <Sparkles className="h-3.5 w-3.5" />
        <span>Scrims Pro Active</span>
      </span>
    );
  }

  if (effectivePlan === "starter") {
    return (
      <button
        type="button"
        onClick={onUpgradeClick}
        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-500/25"
      >
        <Zap className="h-3.5 w-3.5" />
        <span>Starter Active • Upgrade to Pro</span>
      </button>
    );
  }

  if (freeSecondsRemaining > 0) {
    const isWindowRunning =
      Boolean(dailyFreeStartedAt) ||
      freeSecondsRemaining < DAILY_FREE_LIMIT_SECONDS;

    return (
      <button
        type="button"
        onClick={onUpgradeClick}
        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition-colors hover:border-cyan-400/50 hover:text-cyan-300"
      >
        <Clock className="h-3.5 w-3.5" />
        {isWindowRunning ? (
          <span className="tabular-nums">
            Free Daily Trial: {formatRemainingTime(freeSecondsRemaining, true)}{" "}
            left • <span className="font-bold underline">Upgrade</span>
          </span>
        ) : (
          <span>Free Daily Trial: 3h 0m (starts on create)</span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onUpgradeClick}
      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/45 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-300 transition-colors hover:bg-amber-500/25"
    >
      <Crown className="h-3.5 w-3.5" />
      <span>Daily Trial Ended • Upgrade</span>
    </button>
  );
}
