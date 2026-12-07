"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

export type SubscriptionPlan = "free" | "starter" | "pro";

export const DAILY_FREE_LIMIT_SECONDS = 10800; // 3 hours
export const STARTER_PRICE_INR = 99;
export const PRO_PRICE_INR = 399;
export const MERCHANT_UPI_ID = "scrims.site@slc";

export interface OrganizerSubscriptionRow {
  user_id: string;
  plan: SubscriptionPlan;
  expires_at: string | null;
  daily_free_date: string;
  daily_free_seconds_used: number;
  daily_free_started_at: string | null;
  updated_at: string;
}

export interface SubscriptionRequestRow {
  id: string;
  user_id: string;
  user_email: string;
  requested_plan: "starter" | "pro";
  amount: number;
  screenshot_url: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
}

export interface ComputedSubscriptionState {
  row: OrganizerSubscriptionRow | null;
  effectivePlan: SubscriptionPlan;
  dailyFreeStartedAt: string | null;
  freeSecondsUsed: number;
  freeSecondsRemaining: number;
  hasActiveAccess: boolean;
  hasProFeatures: boolean;
  expiresAt: string | null;
}

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getTodayIstDateString(date: Date = new Date()): string {
  return IST_DATE_FORMATTER.format(date);
}

export function isTimestampFromToday(
  iso: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!iso) return false;
  const parsedMs = new Date(iso).getTime();
  if (Number.isNaN(parsedMs)) return false;
  return (
    getTodayIstDateString(new Date(parsedMs)) ===
    getTodayIstDateString(new Date(nowMs))
  );
}

export function formatRemainingTime(
  seconds: number,
  includeSeconds = false
): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;

  if (includeSeconds) {
    if (hours > 0) {
      return `${hours}h ${minutes}m ${secs}s`;
    }
    if (minutes > 0) {
      return `${minutes}m ${secs}s`;
    }
    return `${secs}s`;
  }

  if (clamped > 0 && clamped < 60) {
    return `${clamped}s`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

export function computeSubscriptionState(
  row: OrganizerSubscriptionRow | null
): ComputedSubscriptionState {
  const nowMs = Date.now();
  const expiresMs = row?.expires_at ? new Date(row.expires_at).getTime() : 0;
  const isValidPaid = Boolean(
    row?.expires_at && !Number.isNaN(expiresMs) && expiresMs > nowMs
  );

  let effectivePlan: SubscriptionPlan = "free";
  if (row?.plan === "pro" && isValidPaid) {
    effectivePlan = "pro";
  } else if (row?.plan === "starter" && isValidPaid) {
    effectivePlan = "starter";
  }

  const startedToday = isTimestampFromToday(row?.daily_free_started_at, nowMs);
  const dailyFreeStartedAt = startedToday
    ? row?.daily_free_started_at ?? null
    : null;

  let freeSecondsUsed = 0;
  let freeSecondsRemaining = DAILY_FREE_LIMIT_SECONDS;

  if (dailyFreeStartedAt) {
    const startMs = new Date(dailyFreeStartedAt).getTime();
    const elapsedSeconds = Math.max(0, Math.floor((nowMs - startMs) / 1000));
    freeSecondsUsed = Math.min(DAILY_FREE_LIMIT_SECONDS, elapsedSeconds);
    freeSecondsRemaining = Math.max(
      0,
      DAILY_FREE_LIMIT_SECONDS - elapsedSeconds
    );
  }

  const hasActiveAccess =
    effectivePlan !== "free" || freeSecondsRemaining > 0;
  const hasProFeatures = effectivePlan === "pro" || freeSecondsRemaining > 0;

  return {
    row,
    effectivePlan,
    dailyFreeStartedAt,
    freeSecondsUsed,
    freeSecondsRemaining,
    hasActiveAccess,
    hasProFeatures,
    expiresAt: isValidPaid ? row?.expires_at ?? null : null,
  };
}

async function getRawOrganizerSubscription(
  userId: string
): Promise<OrganizerSubscriptionRow | null> {
  const { data, error } = await supabase
    .from("organizer_subscriptions")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }
  return data as OrganizerSubscriptionRow;
}

/**
 * Starts the organizer's 3-hour daily free hosting window if not already started today (IST).
 * Uses `upsert` on `user_id` so it works cleanly even if no row existed yet.
 */
export async function startDailyFreeWindow(
  userId: string,
  startedAtIso?: string
): Promise<OrganizerSubscriptionRow | null> {
  const existing = await getRawOrganizerSubscription(userId);
  if (existing && isTimestampFromToday(existing.daily_free_started_at)) {
    return existing;
  }

  const today = getTodayIstDateString();
  const nowIso = new Date().toISOString();
  const targetStartIso =
    startedAtIso && isTimestampFromToday(startedAtIso)
      ? startedAtIso
      : nowIso;

  const isExistingToday = existing?.daily_free_date === today;

  const { data: upserted, error } = await supabase
    .from("organizer_subscriptions")
    .upsert(
      {
        user_id: userId,
        plan: existing?.plan ?? "free",
        expires_at: existing?.expires_at ?? null,
        daily_free_date: today,
        daily_free_seconds_used: isExistingToday
          ? existing?.daily_free_seconds_used ?? 0
          : 0,
        daily_free_started_at: targetStartIso,
        updated_at: nowIso,
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();

  if (!error && upserted) {
    return upserted as OrganizerSubscriptionRow;
  }

  return {
    user_id: userId,
    plan: existing?.plan ?? "free",
    expires_at: existing?.expires_at ?? null,
    daily_free_date: today,
    daily_free_seconds_used: isExistingToday
      ? existing?.daily_free_seconds_used ?? 0
      : 0,
    daily_free_started_at: targetStartIso,
    updated_at: nowIso,
  };
}

async function findEarliestTournamentTodayIso(
  userId: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from("tournaments")
    .select("created_at")
    .eq("organizer_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error || !data) return null;

  let earliestIso: string | null = null;
  for (const row of data) {
    const createdAt = row.created_at as string | null;
    if (!createdAt || !isTimestampFromToday(createdAt)) continue;
    if (
      !earliestIso ||
      new Date(createdAt).getTime() < new Date(earliestIso).getTime()
    ) {
      earliestIso = createdAt;
    }
  }
  return earliestIso;
}

export async function fetchOrInitOrganizerSubscription(
  userId: string
): Promise<OrganizerSubscriptionRow | null> {
  const today = getTodayIstDateString();
  const existing = await getRawOrganizerSubscription(userId);

  let resolved: OrganizerSubscriptionRow | null = existing;

  if (!existing) {
    const nowIso = new Date().toISOString();
    const { data: inserted, error: insertError } = await supabase
      .from("organizer_subscriptions")
      .upsert(
        {
          user_id: userId,
          plan: "free",
          expires_at: null,
          daily_free_date: today,
          daily_free_seconds_used: 0,
          daily_free_started_at: null,
          updated_at: nowIso,
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();

    if (!insertError && inserted) {
      resolved = inserted as OrganizerSubscriptionRow;
    }
  } else {
    const startedFromPreviousDay =
      Boolean(existing.daily_free_started_at) &&
      !isTimestampFromToday(existing.daily_free_started_at);

    if (startedFromPreviousDay || existing.daily_free_date < today) {
      const { data: resetRow, error: resetError } = await supabase
        .from("organizer_subscriptions")
        .update({
          daily_free_date: today,
          daily_free_seconds_used: 0,
          daily_free_started_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", userId)
        .select("*")
        .single();

      resolved =
        !resetError && resetRow
          ? (resetRow as OrganizerSubscriptionRow)
          : {
              ...existing,
              daily_free_date: today,
              daily_free_seconds_used: 0,
              daily_free_started_at: null,
            };
    }
  }

  // Auto-heal: if organizer is on free plan, daily_free_started_at is unset today,
  // and they already created a tournament today, anchor the 3h window to it.
  const state = computeSubscriptionState(resolved);
  if (state.effectivePlan === "free" && !state.dailyFreeStartedAt) {
    const earliestTodayIso = await findEarliestTournamentTodayIso(userId);
    if (earliestTodayIso) {
      const healed = await startDailyFreeWindow(userId, earliestTodayIso);
      if (healed) return healed;
    }
  }

  return resolved;
}

const DEFAULT_SUBSCRIPTION_STATE: ComputedSubscriptionState = {
  row: null,
  effectivePlan: "free",
  dailyFreeStartedAt: null,
  freeSecondsUsed: 0,
  freeSecondsRemaining: DAILY_FREE_LIMIT_SECONDS,
  hasActiveAccess: true,
  hasProFeatures: true,
  expiresAt: null,
};

export function useOrganizerSubscription(userId: string | null | undefined) {
  const [computed, setComputed] = useState<ComputedSubscriptionState>(
    DEFAULT_SUBSCRIPTION_STATE
  );
  const [loading, setLoading] = useState(Boolean(userId));
  const rowRef = useRef<OrganizerSubscriptionRow | null>(null);

  const reload = useCallback(async () => {
    if (!userId) {
      rowRef.current = null;
      setComputed(DEFAULT_SUBSCRIPTION_STATE);
      setLoading(false);
      return;
    }
    setLoading(true);
    const fetched = await fetchOrInitOrganizerSubscription(userId);
    rowRef.current = fetched;
    setComputed(computeSubscriptionState(fetched));
    setLoading(false);
  }, [userId]);

  const startWindow = useCallback(
    async (startedAtIso?: string) => {
      if (!userId) return null;
      const updated = await startDailyFreeWindow(userId, startedAtIso);
      if (updated) {
        rowRef.current = updated;
        setComputed(computeSubscriptionState(updated));
      }
      return updated;
    },
    [userId]
  );

  useEffect(() => {
    if (!userId) return;
    let active = true;

    async function loadInitial() {
      const fetched = await fetchOrInitOrganizerSubscription(userId!);
      if (!active) return;
      rowRef.current = fetched;
      setComputed(computeSubscriptionState(fetched));
      setLoading(false);
    }

    loadInitial();

    return () => {
      active = false;
    };
  }, [userId]);

  // Real-time 1-second local countdown while today's 3-hour window is active (zero DB writes)
  useEffect(() => {
    if (!userId) return;
    if (computed.effectivePlan !== "free") return;
    if (!computed.dailyFreeStartedAt) return;
    if (computed.freeSecondsRemaining <= 0) return;

    const intervalId = window.setInterval(() => {
      if (!rowRef.current) return;
      setComputed(computeSubscriptionState(rowRef.current));
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    computed.dailyFreeStartedAt,
    computed.effectivePlan,
    computed.freeSecondsRemaining,
    userId,
  ]);

  return {
    ...computed,
    loading: userId ? loading : false,
    reload,
    startDailyFreeWindow: startWindow,
  };
}
