"use client";

import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { supabase } from "@/lib/supabase";

interface SubscriptionRequestItem {
  id: string;
  user_id: string;
  user_email: string;
  requested_plan: "starter" | "pro";
  amount: number;
  screenshot_url: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  reviewed_at: string | null;
}

function AdminLoadingState({ message }: { message: string }) {
  return (
    <div className="mt-8 flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-8">
      <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
      <p className="text-sm text-zinc-400">{message}</p>
    </div>
  );
}

function AdminPanelContent() {
  const router = useRouter();
  const [requests, setRequests] = useState<SubscriptionRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      return { unauthorized: true as const };
    }

    const res = await fetch("/api/admin/requests", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
      cache: "no-store",
    });

    if (res.status === 401 || res.status === 403) {
      return { unauthorized: true as const };
    }

    const payload = (await res.json()) as {
      requests?: SubscriptionRequestItem[];
      error?: string;
    };

    if (!res.ok) {
      return { error: payload.error ?? "Failed to load upgrade requests." };
    }

    return { requests: payload.requests ?? [] };
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        const result = await loadRequests();
        if (!active) return;

        if (result.unauthorized) {
          router.replace("/");
          return;
        }

        if (result.error) {
          setError(result.error);
        } else {
          setRequests(result.requests ?? []);
          setError(null);
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to verify admin access."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void init();

    return () => {
      active = false;
    };
  }, [loadRequests, router]);

  async function handleRefresh() {
    setRefreshing(true);
    setError(null);
    setStatusMessage(null);
    try {
      const result = await loadRequests();
      if (result.unauthorized) {
        router.replace("/");
        return;
      }
      if (result.error) {
        setError(result.error);
      } else {
        setRequests(result.requests ?? []);
      }
    } finally {
      setRefreshing(false);
    }
  }

  async function handleAction(id: string, action: "approve" | "reject") {
    setActingId(id);
    setError(null);
    setStatusMessage(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        router.replace("/");
        return;
      }

      const res = await fetch(`/api/admin/requests/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ action }),
      });

      if (res.status === 401 || res.status === 403) {
        router.replace("/");
        return;
      }

      const payload = (await res.json()) as {
        request?: SubscriptionRequestItem;
        error?: string;
      };

      if (!res.ok || !payload.request) {
        setError(payload.error ?? `Failed to ${action} request.`);
        return;
      }

      setRequests((prev) =>
        prev.map((item) => (item.id === id ? payload.request! : item))
      );
      setStatusMessage(
        action === "approve"
          ? `Approved ${payload.request.user_email} for 30 days (${payload.request.requested_plan.toUpperCase()}).`
          : `Rejected request from ${payload.request.user_email}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Failed to ${action} request.`
      );
    } finally {
      setActingId(null);
    }
  }

  if (loading) {
    return <AdminLoadingState message="Verifying admin clearance…" />;
  }

  const pendingCount = requests.filter((r) => r.status === "pending").length;

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Private Admin Console</span>
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-white">
            UPI Upgrade Requests
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Verify UPI payment screenshots and activate 30-day organizer plans in
            1 tap.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 font-mono text-xs font-bold text-amber-300">
            {pendingCount} Pending
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-zinc-700 hover:text-white disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-sm text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-sm text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {requests.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 px-6 py-14 text-center">
          <Clock className="h-8 w-8 text-zinc-600" />
          <p className="mt-3 text-sm font-semibold text-zinc-300">
            No upgrade requests yet
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Submitted Starter and Scrims Pro UPI proofs will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((item) => {
            const isPending = item.status === "pending";
            const isActing = actingId === item.id;
            return (
              <div
                key={item.id}
                className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.requested_plan === "pro" ? (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-300">
                        <Crown className="h-3 w-3" />
                        Scrims Pro • ₹{item.amount}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-300">
                        Starter • ₹{item.amount}
                      </span>
                    )}

                    <span
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${
                        item.status === "approved"
                          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                          : item.status === "rejected"
                            ? "border-rose-500/35 bg-rose-500/10 text-rose-300"
                            : "border-amber-500/35 bg-amber-500/10 text-amber-300"
                      }`}
                    >
                      {item.status}
                    </span>

                    <span className="font-mono text-xs text-zinc-500">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                  </div>

                  <p className="truncate text-sm font-bold text-white">
                    {item.user_email}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewUrl(item.screenshot_url)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-cyan-500/40 hover:text-cyan-300"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>View Proof</span>
                  </button>

                  {isPending && (
                    <>
                      <button
                        type="button"
                        disabled={isActing}
                        onClick={() => handleAction(item.id, "approve")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.28)] transition-colors hover:bg-emerald-400 disabled:opacity-50"
                      >
                        {isActing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                        )}
                        <span>Approve (30 Days)</span>
                      </button>

                      <button
                        type="button"
                        disabled={isActing}
                        onClick={() => handleAction(item.id, "reject")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-bold text-white">
                UPI Payment Screenshot
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-cyan-300 hover:border-cyan-500/40"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>Open</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewUrl(null)}
                  className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="UPI payment proof"
              className="max-h-[70vh] w-full rounded-xl border border-zinc-800 object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  return (
    <div className="min-h-screen bg-[#0a0a0c] text-zinc-100">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 pb-16 pt-6 sm:px-6">
        <Suspense
          fallback={<AdminLoadingState message="Loading admin panel…" />}
        >
          <AdminPanelContent />
        </Suspense>
      </main>
    </div>
  );
}
