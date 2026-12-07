"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Loader2,
  Send,
  Smartphone,
  Sparkles,
  Upload,
  X,
  Zap,
} from "lucide-react";
import {
  MERCHANT_UPI_ID,
  PRO_PRICE_INR,
  STARTER_PRICE_INR,
} from "@/lib/subscription";
import { supabase } from "@/lib/supabase";

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  userEmail: string;
  defaultPlan?: "starter" | "pro";
  reasonMessage?: string | null;
  onSubmitted?: () => void;
}

const PLAN_DETAILS = {
  starter: {
    name: "Starter Monthly",
    price: STARTER_PRICE_INR,
    badge: "24/7 Hosting",
    features: [
      "Unlimited 24/7 tournament creation (no 3h/day cap)",
      "Single-match points tables & PNG export",
      "UPI entry fee collection & slot management",
      "Winner Payouts WhatsApp shortcuts",
    ],
  },
  pro: {
    name: "Scrims Pro Monthly",
    price: PRO_PRICE_INR,
    badge: "Full Broadcast Suite",
    features: [
      "Everything in Starter 24/7 with zero limits",
      "Multi-match series (+ Add Match & Overall Standings)",
      "Custom clan / tournament logo on PNG graphics",
      'Removes "Powered by Scrims • scrims.site" watermark',
    ],
  },
} as const;

export function UpgradeModal({
  open,
  onClose,
  userId,
  userEmail,
  defaultPlan = "pro",
  reasonMessage,
  onSubmitted,
}: UpgradeModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<"starter" | "pro">(
    defaultPlan
  );
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    return () => {
      if (proofPreview) {
        URL.revokeObjectURL(proofPreview);
      }
    };
  }, [proofPreview]);

  if (!open) return null;

  const activePlan = PLAN_DETAILS[selectedPlan];
  const upiLink = `upi://pay?pa=${encodeURIComponent(
    MERCHANT_UPI_ID
  )}&pn=${encodeURIComponent("Scrims")}&am=${activePlan.price}&cu=INR`;

  async function handleCopyUpi() {
    try {
      await navigator.clipboard.writeText(MERCHANT_UPI_ID);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setError("Could not copy UPI ID to clipboard.");
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0] ?? null;

    if (proofPreview) {
      URL.revokeObjectURL(proofPreview);
      setProofPreview(null);
    }

    if (!file) {
      setProofFile(null);
      return;
    }

    if (!file.type.startsWith("image/")) {
      setError("Please upload a valid image file (PNG, JPG, or WEBP).");
      setProofFile(null);
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Screenshot must be 5 MB or smaller.");
      setProofFile(null);
      return;
    }

    setProofFile(file);
    setProofPreview(URL.createObjectURL(file));
  }

  async function handleSubmitRequest(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!proofFile) {
      setError("Please upload your UPI payment screenshot first.");
      return;
    }

    setSubmitting(true);
    try {
      const fileExt = proofFile.name.split(".").pop()?.toLowerCase() || "png";
      const filePath = `${userId}/${Date.now()}-${selectedPlan}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("subscription-proofs")
        .upload(filePath, proofFile, {
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) {
        setError(`Failed to upload payment proof: ${uploadError.message}`);
        return;
      }

      const { data: urlData } = supabase.storage
        .from("subscription-proofs")
        .getPublicUrl(filePath);

      const { error: insertError } = await supabase
        .from("subscription_requests")
        .insert({
          user_id: userId,
          user_email: userEmail,
          requested_plan: selectedPlan,
          amount: activePlan.price,
          screenshot_url: urlData.publicUrl,
          status: "pending",
        });

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setSubmitted(true);
      onSubmitted?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to submit upgrade request."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Upgrade Scrims Plan"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="my-auto w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800/80 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              <Crown className="h-3 w-3" />
              <span>Upgrade Scrims Plan</span>
            </div>
            <h2 className="mt-2 text-xl font-extrabold text-white">
              Unlock 24/7 Hosting &amp; Broadcast Pro
            </h2>
            {reasonMessage && (
              <p className="mt-1 text-xs text-amber-300">{reasonMessage}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-400 transition-colors hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {submitted ? (
          <div className="py-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-xl font-bold text-white">
              Upgrade Request Submitted!
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-300">
              Your{" "}
              <span className="font-bold text-emerald-300">
                {activePlan.name} (₹{activePlan.price})
              </span>{" "}
              payment proof is queued for verification. Once approved, your
              account activates for 30 days automatically.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 inline-flex items-center justify-center rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-zinc-950 hover:bg-emerald-400"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitRequest} className="mt-5 space-y-5">
            {/* Plan Selector */}
            <div className="grid gap-3 sm:grid-cols-2">
              {(["starter", "pro"] as const).map((planKey) => {
                const plan = PLAN_DETAILS[planKey];
                const isSelected = selectedPlan === planKey;
                return (
                  <button
                    key={planKey}
                    type="button"
                    onClick={() => setSelectedPlan(planKey)}
                    className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                      isSelected
                        ? planKey === "pro"
                          ? "border-cyan-400/70 bg-cyan-500/10 shadow-[0_0_24px_rgba(34,211,238,0.12)]"
                          : "border-emerald-500/70 bg-emerald-500/10 shadow-[0_0_24px_rgba(16,185,129,0.12)]"
                        : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
                          {planKey === "pro" ? (
                            <Sparkles className="h-4 w-4 text-cyan-400" />
                          ) : (
                            <Zap className="h-4 w-4 text-emerald-400" />
                          )}
                          {plan.name}
                        </span>
                        <span className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                          {plan.badge}
                        </span>
                      </div>

                      <p className="mt-2 font-mono text-2xl font-black text-white">
                        ₹{plan.price}
                        <span className="text-xs font-medium text-zinc-400">
                          {" "}
                          / 30 days
                        </span>
                      </p>

                      <ul className="mt-3 space-y-1.5 text-xs text-zinc-300">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* UPI Payment Step */}
            <div className="grid gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 sm:grid-cols-12 sm:items-center">
              <div className="flex flex-col items-center sm:col-span-5">
                <div className="rounded-2xl border border-zinc-700 bg-white p-3">
                  <QRCodeSVG
                    value={upiLink}
                    size={148}
                    bgColor="#ffffff"
                    fgColor="#09090b"
                    level="M"
                  />
                </div>
                <p className="mt-2 text-[11px] text-zinc-400">
                  Scan to pay{" "}
                  <span className="font-mono font-bold text-emerald-300">
                    ₹{activePlan.price}
                  </span>
                </p>
              </div>

              <div className="space-y-3 sm:col-span-7">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                      Pay to UPI ID
                    </p>
                    <p className="truncate font-mono text-sm font-bold text-cyan-300">
                      {MERCHANT_UPI_ID}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20"
                  >
                    {copiedUpi ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy UPI ID</span>
                      </>
                    )}
                  </button>
                </div>

                <a
                  href={upiLink}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-xs font-extrabold text-zinc-950 shadow-[0_0_20px_rgba(34,211,238,0.25)] transition-all hover:bg-cyan-300 sm:text-sm"
                >
                  <Smartphone className="h-4 w-4" />
                  <span>Pay ₹{activePlan.price} via UPI App</span>
                </a>

                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-700 bg-zinc-950/70 px-3 py-3 text-center transition-colors hover:border-emerald-500/60">
                  <Upload className="h-4 w-4 text-zinc-400" />
                  <span className="mt-1 text-xs font-semibold text-zinc-200">
                    {proofFile
                      ? proofFile.name
                      : "Upload Payment Screenshot (Required)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                {proofPreview && (
                  <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 p-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={proofPreview}
                      alt="Subscription payment proof preview"
                      className="mx-auto max-h-28 rounded-lg object-contain"
                    />
                  </div>
                )}
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-zinc-950 shadow-[0_0_24px_rgba(16,185,129,0.3)] transition-all hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Submitting Upgrade Request…</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>
                    Submit Upgrade Request ({activePlan.name} • ₹
                    {activePlan.price})
                  </span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
