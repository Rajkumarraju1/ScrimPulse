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
  freeSecondsUsed: number;
  freeSecondsRemaining: number;
  hasActiveAccess: boolean;
  hasProFeatures: boolean;
  expiresAt: string | null;
}

export function getTodayUtcDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export function formatRemainingTime(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

export function computeSubscriptionState(
  row: OrganizerSubscriptionRow | null
): ComputedSubscriptionState {
  const today = getTodayUtcDateString();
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

  const isSameDay = row?.daily_free_date === today;
  const freeSecondsUsed = isSameDay
    ? Math.min(
        DAILY_FREE_LIMIT_SECONDS,
        Math.max(0, row?.daily_free_seconds_used ?? 0)
      )
    : 0;
  const freeSecondsRemaining = Math.max(
    0,
    DAILY_FREE_LIMIT_SECONDS - freeSecondsUsed
  );

  const hasActiveAccess =
    effectivePlan !== "free" || freeSecondsRemaining > 0;
  const hasProFeatures = effectivePlan === "pro" || freeSecondsRemaining > 0;

  return {
    row,
    effectivePlan,
    freeSecondsUsed,
    freeSecondsRemaining,
    hasActiveAccess,
    hasProFeatures,
    expiresAt: isValidPaid ? row?.expires_at ?? null : null,
  };
}

export async function fetchOrInitOrganizerSubscription(
  userId: string
): Promise<OrganizerSubscriptionRow | null> {
  const today = getTodayUtcDateString();

  const { data: existing, error: fetchError } = await supabase
    .from("organizer_subscriptions")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchError) {
    return null;
  }

  if (!existing) {
    const { data: inserted, error: insertError } = await supabase
      .from("organizer_subscriptions")
      .insert({
        user_id: userId,
        plan: "free",
        expires_at: null,
        daily_free_date: today,
        daily_free_seconds_used: 0,
      })
      .select("*")
      .single();

    if (insertError) return null;
    return inserted as OrganizerSubscriptionRow;
  }

  const typed = existing as OrganizerSubscriptionRow;
  if (typed.daily_free_date < today) {
    const { data: resetRow, error: resetError } = await supabase
      .from("organizer_subscriptions")
      .update({
        daily_free_date: today,
        daily_free_seconds_used: 0,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", userId)
      .select("*")
      .single();

    if (!resetError && resetRow) {
      return resetRow as OrganizerSubscriptionRow;
    }
    return {
      ...typed,
      daily_free_date: today,
      daily_free_seconds_used: 0,
    };
  }

  return typed;
}

const DEFAULT_SUBSCRIPTION_STATE: ComputedSubscriptionState = {
  row: null,
  effectivePlan: "free",
  freeSecondsUsed: 0,
  freeSecondsRemaining: DAILY_FREE_LIMIT_SECONDS,
  hasActiveAccess: true,
  hasProFeatures: true,
  expiresAt: null,
};

export function useOrganizerSubscription(
  userId: string | null | undefined,
  trackUsage = false
) {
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

  useEffect(() => {
    if (!userId || !trackUsage) return;
    if (computed.effectivePlan !== "free") return;
    if (computed.freeSecondsRemaining <= 0) return;

    let active = true;

    const intervalId = window.setInterval(async () => {
      const current = rowRef.current;
      if (!current || !active) return;

      const today = getTodayUtcDateString();
      const baseUsed =
        current.daily_free_date < today ? 0 : current.daily_free_seconds_used;

      if (baseUsed >= DAILY_FREE_LIMIT_SECONDS) return;

      const nextUsed = Math.min(DAILY_FREE_LIMIT_SECONDS, baseUsed + 60);
      const { data: updated, error } = await supabase
        .from("organizer_subscriptions")
        .update({
          daily_free_date: today,
          daily_free_seconds_used: nextUsed,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", userId)
        .select("*")
        .single();

      if (!active) return;

      if (!error && updated) {
        const nextRow = updated as OrganizerSubscriptionRow;
        rowRef.current = nextRow;
        setComputed(computeSubscriptionState(nextRow));
      }
    }, 60000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [computed.effectivePlan, computed.freeSecondsRemaining, trackUsage, userId]);

  return {
    ...computed,
    loading: userId ? loading : false,
    reload,
  };
}
