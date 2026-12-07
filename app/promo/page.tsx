"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  Flame,
  Image as ImageIcon,
  MessageCircle,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";

const TOTAL_DURATION_MS = 20_000;

const SCENE_SEGMENTS = [
  { id: 1, startMs: 0, endMs: 4_000, label: "Problem" },
  { id: 2, startMs: 4_000, endMs: 9_000, label: "1-Link Signup" },
  { id: 3, startMs: 9_000, endMs: 15_000, label: "Multi-Match" },
  { id: 4, startMs: 15_000, endMs: 20_000, label: "Export & CTA" },
] as const;

const SCENE_3_STANDINGS = [
  {
    rank: 1,
    team: "TEAM PHOENIX",
    kills: 26,
    place: 28,
    total: 54,
  },
  {
    rank: 2,
    team: "SOUL VORTEX",
    kills: 21,
    place: 25,
    total: 46,
  },
  {
    rank: 3,
    team: "NOVA ESPORTS",
    kills: 18,
    place: 21,
    total: 39,
  },
  {
    rank: 4,
    team: "APEX PREDATORS",
    kills: 15,
    place: 16,
    total: 31,
  },
];

function lerpInt(target: number, progress: number): number {
  const clamped = Math.min(1, Math.max(0, progress));
  return Math.round(target * clamped);
}

export default function PromoReelPage() {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [controlsVisible, setControlsVisible] = useState(true);

  const elapsedRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  // Hide Replay / Pause overlay automatically after 2 seconds of active playback
  useEffect(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }

    if (!isPlaying) {
      return;
    }

    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 2000);

    return () => {
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
  }, [isPlaying]);

  // Smooth 60fps requestAnimationFrame clock for the 20s reel
  useEffect(() => {
    if (!isPlaying) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;

    function tick(now: number) {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const delta = now - lastFrameRef.current;
      lastFrameRef.current = now;

      const next = Math.min(TOTAL_DURATION_MS, elapsedRef.current + delta);
      elapsedRef.current = next;
      setElapsedMs(next);

      if (next < TOTAL_DURATION_MS) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setIsPlaying(false);
      }
    }

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying]);

  function handleTogglePlayPause() {
    if (elapsedRef.current >= TOTAL_DURATION_MS) {
      handleReplay();
      return;
    }
    setIsPlaying((prev) => {
      const next = !prev;
      if (!next) setControlsVisible(true);
      return next;
    });
  }

  function handleReplay() {
    elapsedRef.current = 0;
    lastFrameRef.current = null;
    setElapsedMs(0);
    setControlsVisible(true);
    setIsPlaying(true);
  }

  function handleRevealControlsTemporarily() {
    setControlsVisible(true);
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
    }
    if (isPlaying) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2000);
    }
  }

  const activeScene =
    elapsedMs < 4_000
      ? 1
      : elapsedMs < 9_000
        ? 2
        : elapsedMs < 15_000
          ? 3
          : 4;

  // Per-scene sub-progress values
  const s1Progress = Math.min(1, elapsedMs / 4_000);
  const s1FadeOut = elapsedMs >= 2_800 && elapsedMs < 4_000;

  const s2Elapsed = Math.max(0, elapsedMs - 4_000);
  const s2SlotApproved = s2Elapsed >= 2_500;

  const s3Elapsed = Math.max(0, elapsedMs - 9_000);
  const s3ActivePill: 1 | 2 | 3 | "overall" =
    s3Elapsed < 1_150
      ? 1
      : s3Elapsed < 2_300
        ? 2
        : s3Elapsed < 3_450
          ? 3
          : "overall";
  const s3CountProgress = Math.min(1, s3Elapsed / 4_600);

  const s4Elapsed = Math.max(0, elapsedMs - 15_000);
  const s4ShowExportBadge = s4Elapsed >= 1_200;
  const s4ShowCta = s4Elapsed >= 2_000;

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-[#040406] p-0 sm:p-4">
      {/* 9:16 Vertical Mobile Stage */}
      <div
        onClick={handleRevealControlsTemporarily}
        className="relative aspect-[9/16] w-full max-w-[420px] overflow-hidden bg-[#09090b] text-zinc-100 shadow-[0_0_80px_rgba(16,185,129,0.16)] sm:rounded-[30px] sm:border sm:border-zinc-800"
      >
        {/* Subtle Background Grid & Tactical Glow */}
        <div className="bg-esports-grid pointer-events-none absolute inset-0 opacity-70" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.22),rgba(34,211,238,0.08)_48%,transparent_78%)]"
        />

        {/* Top Reel Story Progress Bars */}
        <div className="relative z-30 px-3.5 pt-3">
          <div className="grid grid-cols-4 gap-1.5">
            {SCENE_SEGMENTS.map((seg) => {
              const segSpan = seg.endMs - seg.startMs;
              const segPct = Math.min(
                100,
                Math.max(0, ((elapsedMs - seg.startMs) / segSpan) * 100)
              );
              return (
                <div
                  key={seg.id}
                  className="h-1 overflow-hidden rounded-full bg-zinc-800/90"
                >
                  <div
                    style={{ width: `${segPct}%` }}
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-none"
                  />
                </div>
              );
            })}
          </div>

          {/* Persistent scrims.site Brand Header */}
          <div className="mt-3 flex items-center justify-between">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-zinc-950/85 px-3 py-1.5 backdrop-blur-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-mark.png"
                alt="Scrims"
                className="h-5 w-5 rounded object-cover"
              />
              <span className="text-xs font-black tracking-wide text-white">
                scrims.site
              </span>
            </div>

            <span className="rounded-full border border-zinc-800 bg-zinc-950/80 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              BGMI • FF MAX
            </span>
          </div>
        </div>

        {/* Auto-Hiding Replay / Pause Overlay (fades out after 2s) */}
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute right-3.5 top-16 z-40 flex items-center gap-1.5 transition-all duration-300 ${
            controlsVisible || !isPlaying
              ? "translate-y-0 opacity-100"
              : "pointer-events-none -translate-y-1 opacity-0"
          }`}
        >
          <button
            type="button"
            onClick={handleTogglePlayPause}
            aria-label={isPlaying ? "Pause reel" : "Play reel"}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700/80 bg-zinc-950/90 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 backdrop-blur-md hover:border-zinc-500 hover:text-white"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3 w-3" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3" />
                <span>{elapsedMs >= TOTAL_DURATION_MS ? "Play" : "Resume"}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReplay}
            aria-label="Replay reel"
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 backdrop-blur-md hover:bg-emerald-500/25"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Replay</span>
          </button>
        </div>

        {/* Scene Stage Container */}
        <div className="relative z-20 flex h-[calc(100%-74px)] flex-col justify-between px-4 pb-5 pt-4">
          {/* SCENE 1 (0–4s): The Problem */}
          <section
            className={`absolute inset-x-4 bottom-5 top-4 flex flex-col justify-center transition-all duration-500 ${
              activeScene === 1
                ? "translate-y-0 scale-100 opacity-100"
                : "pointer-events-none -translate-y-4 scale-95 opacity-0"
            }`}
          >
            <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-rose-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Every Custom Room Host</span>
            </div>

            <h1 className="mt-4 text-[1.75rem] font-black leading-[1.12] tracking-tight text-white">
              Still making points tables{" "}
              <span className="text-rose-400">manually</span> after every custom
              room?
            </h1>

            {/* Messy Manual Typing Card Fading Out */}
            <div
              className={`mt-6 rounded-2xl border border-rose-500/30 bg-zinc-950/90 p-4 font-mono text-xs shadow-xl transition-all duration-700 ${
                s1FadeOut
                  ? "translate-y-2 scale-95 opacity-25 blur-[1px]"
                  : "translate-y-0 scale-100 opacity-100"
              }`}
            >
              <div className="mb-3 flex items-center justify-between border-b border-zinc-800 pb-2 text-[10px] text-zinc-500">
                <span>scrim_results_final_v4.txt</span>
                <span className="text-rose-400">Unsaved</span>
              </div>

              <div className="space-y-2.5 text-zinc-300">
                <div className="flex items-center justify-between rounded-lg bg-zinc-900/90 px-3 py-2">
                  <span className={s1Progress > 0.35 ? "line-through text-zinc-500" : ""}>
                    1. Alpha - 12 + 7 = 19?
                  </span>
                  <span className="text-[10px] text-amber-400">check math</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-zinc-900/90 px-3 py-2">
                  <span className={s1Progress > 0.55 ? "line-through text-zinc-500" : ""}>
                    2. Vortex - rank #2 = 9 + 11
                  </span>
                  <span className="text-[10px] text-rose-400">typo</span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-300">
                  <span>
                    3. Nova - rank{" "}
                    <span className="inline-block animate-pulse font-bold text-white">
                      _
                    </span>
                  </span>
                  <span className="text-[10px] font-bold">25m wasted</span>
                </div>
              </div>
            </div>

            {/* Bridge Teaser */}
            <div
              className={`mt-5 flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-300 transition-all duration-500 ${
                s1FadeOut
                  ? "translate-y-0 opacity-100"
                  : "translate-y-3 opacity-0"
              }`}
            >
              <Flame className="h-4 w-4 text-emerald-400" />
              <span>Automate it in 60 seconds with Scrims</span>
            </div>
          </section>

          {/* SCENE 2 (4–9s): 1-Link Registration & UPI */}
          <section
            className={`absolute inset-x-4 bottom-5 top-4 flex flex-col justify-center transition-all duration-500 ${
              activeScene === 2
                ? "translate-y-0 scale-100 opacity-100"
                : activeScene < 2
                  ? "pointer-events-none translate-y-6 scale-95 opacity-0"
                  : "pointer-events-none -translate-y-4 scale-95 opacity-0"
            }`}
          >
            <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>1-Link Squad Signup</span>
            </div>

            <h2 className="mt-3 text-2xl font-black leading-tight text-white">
              Verified Roster &amp;{" "}
              <span className="text-emerald-400">UPI Proof</span> in One Link
            </h2>

            {/* Simulated /t/[id] Card */}
            <div className="relative mt-4 space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/95 p-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2.5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                    scrims.site/t/bgmi-night-01
                  </p>
                  <p className="text-sm font-extrabold text-white">
                    TEAM PHOENIX
                  </p>
                </div>

                {/* Slot Approved Stamp */}
                <div
                  className={`inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-extrabold text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.4)] transition-all duration-500 ${
                    s2SlotApproved
                      ? "scale-100 opacity-100"
                      : "scale-75 opacity-0"
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Slot Approved</span>
                </div>
              </div>

              {/* Validated Captain WhatsApp */}
              <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-zinc-900/90 px-3 py-2">
                <div className="flex items-center gap-2">
                  <MessageCircle className="h-4 w-4 text-emerald-400" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-zinc-500">
                      Captain WhatsApp
                    </p>
                    <p className="font-mono text-xs font-bold text-white">
                      9876543210
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  <Check className="h-3 w-3" />
                  10-Digit Valid
                </span>
              </div>

              {/* IGN + 10-digit UID Roster Rows */}
              <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-2.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  <span>Squad Roster</span>
                  <span className="text-cyan-300">IGN + 10-Digit UID</span>
                </div>

                {[
                  { ign: "PHX・VIPER", uid: "5129048219" },
                  { ign: "PHX・BLAZE", uid: "5194028174" },
                ].map((p, idx) => (
                  <div
                    key={p.uid}
                    className={`flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs transition-all duration-500 ${
                      s2Elapsed >= 450 + idx * 450
                        ? "translate-x-0 opacity-100"
                        : "-translate-x-3 opacity-0"
                    }`}
                  >
                    <span className="font-semibold text-white">{p.ign}</span>
                    <span className="font-mono text-[11px] text-cyan-300">
                      UID {p.uid}
                    </span>
                  </div>
                ))}
              </div>

              {/* UPI Screenshot Upload Card */}
              <div
                className={`flex items-center justify-between rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-2.5 transition-all duration-500 ${
                  s2Elapsed >= 1_400
                    ? "translate-y-0 opacity-100"
                    : "translate-y-3 opacity-0"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/40 bg-zinc-950 text-cyan-300">
                    <ImageIcon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">
                      upi_payment_proof.jpg
                    </p>
                    <p className="text-[10px] text-cyan-300">
                      ₹50 Entry Attached
                    </p>
                  </div>
                </div>
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              </div>
            </div>
          </section>

          {/* SCENE 3 (9–15s): Multi-Match Series */}
          <section
            className={`absolute inset-x-4 bottom-5 top-4 flex flex-col justify-center transition-all duration-500 ${
              activeScene === 3
                ? "translate-y-0 scale-100 opacity-100"
                : activeScene < 3
                  ? "pointer-events-none translate-y-6 scale-95 opacity-0"
                  : "pointer-events-none -translate-y-4 scale-95 opacity-0"
            }`}
          >
            <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-cyan-500/40 bg-cyan-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              <Trophy className="h-3.5 w-3.5" />
              <span>Multi-Match Standings</span>
            </div>

            <h2 className="mt-3 text-2xl font-black leading-tight text-white">
              Map-by-Map Scores to{" "}
              <span className="text-cyan-400">Overall Totals</span>
            </h2>

            {/* Map Pills Switching Over to Overall Standings */}
            <div className="mt-4 flex flex-wrap gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-2.5">
              {(
                [
                  { key: 1 as const, label: "Match 1 • Erangel" },
                  { key: 2 as const, label: "Match 2 • Rondo" },
                  { key: 3 as const, label: "Match 3 • Miramar" },
                ] as const
              ).map((pill) => {
                const isSelected = s3ActivePill === pill.key;
                return (
                  <span
                    key={pill.key}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-all duration-300 ${
                      isSelected
                        ? "scale-105 border-emerald-400/70 bg-emerald-500/20 text-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.28)]"
                        : "border-zinc-800 bg-zinc-900/70 text-zinc-400"
                    }`}
                  >
                    {pill.label}
                  </span>
                );
              })}

              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold transition-all duration-300 ${
                  s3ActivePill === "overall"
                    ? "scale-105 border-cyan-400 bg-cyan-400/20 text-cyan-200 shadow-[0_0_18px_rgba(34,211,238,0.35)]"
                    : "border-zinc-800 bg-zinc-900/70 text-zinc-400"
                }`}
              >
                <Trophy className="h-3 w-3 text-amber-300" />
                <span>Overall Standings</span>
              </span>
            </div>

            {/* Live Counting Points Rows */}
            <div className="mt-3 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/95 shadow-2xl">
              <div className="grid grid-cols-12 border-b border-zinc-800 bg-zinc-900/70 px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                <span className="col-span-2">#</span>
                <span className="col-span-5">Team</span>
                <span className="col-span-2 text-right">Kill</span>
                <span className="col-span-3 text-right text-emerald-400">
                  Total
                </span>
              </div>

              <div className="divide-y divide-zinc-800/70">
                {SCENE_3_STANDINGS.map((row, idx) => {
                  const rowProgress = Math.min(
                    1,
                    Math.max(0, s3CountProgress * 1.15 - idx * 0.08)
                  );
                  const liveKills = lerpInt(row.kills, rowProgress);
                  const liveTotal = lerpInt(row.total, rowProgress);
                  return (
                    <div
                      key={row.team}
                      className={`grid grid-cols-12 items-center px-3.5 py-3 text-xs ${
                        idx === 0 ? "bg-emerald-500/[0.09]" : ""
                      }`}
                    >
                      <span
                        className={`col-span-2 font-mono font-extrabold ${
                          idx === 0
                            ? "text-amber-300"
                            : idx === 1
                              ? "text-zinc-200"
                              : "text-zinc-400"
                        }`}
                      >
                        #{row.rank}
                      </span>
                      <span className="col-span-5 truncate font-bold text-white">
                        {row.team}
                      </span>
                      <span className="col-span-2 text-right font-mono font-semibold text-cyan-300">
                        {liveKills}
                      </span>
                      <span className="col-span-3 text-right font-mono text-sm font-black text-emerald-400">
                        {liveTotal}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* SCENE 4 (15–20s): Broadcast PNG & Free Trial CTA */}
          <section
            className={`absolute inset-x-4 bottom-5 top-4 flex flex-col justify-center transition-all duration-500 ${
              activeScene === 4
                ? "translate-y-0 scale-100 opacity-100"
                : "pointer-events-none translate-y-6 scale-95 opacity-0"
            }`}
          >
            <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Instant Broadcast PNG</span>
            </div>

            {/* Broadcast Points Table Graphic Miniature */}
            <div className="mt-3 overflow-hidden rounded-2xl border border-emerald-500/40 bg-[#09090b] shadow-[0_0_40px_rgba(16,185,129,0.2)]">
              <div className="h-1.5 w-full bg-gradient-to-r from-emerald-500 via-cyan-400 to-emerald-500" />
              <div className="border-b border-zinc-800/90 bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.22),transparent_70%)] px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-400">
                      SCRIMS OFFICIAL STANDINGS
                    </p>
                    <h3 className="mt-0.5 text-base font-black uppercase text-white">
                      MIDNIGHT T1 CUSTOMS
                    </h3>
                    <p className="text-[10px] font-semibold text-cyan-300">
                      BGMI • Squad • Overall (Erangel • Rondo • Miramar)
                    </p>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1 rounded-lg bg-cyan-400 px-2.5 py-1 text-[10px] font-extrabold text-zinc-950 transition-all duration-500 ${
                      s4ShowExportBadge
                        ? "scale-100 opacity-100"
                        : "scale-75 opacity-0"
                    }`}
                  >
                    <Download className="h-3 w-3" />
                    <span>PNG Ready</span>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-zinc-800/70 px-3 py-2 text-xs">
                {SCENE_3_STANDINGS.slice(0, 3).map((row, idx) => (
                  <div
                    key={row.team}
                    className={`my-1 flex items-center justify-between rounded-xl px-2.5 py-2 ${
                      idx === 0
                        ? "border border-amber-400/40 bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-transparent"
                        : ""
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-black ${
                          idx === 0
                            ? "bg-amber-400 text-zinc-950"
                            : "bg-zinc-900 text-zinc-300"
                        }`}
                      >
                        {idx === 0 && <Crown className="h-3 w-3" />}#{row.rank}
                      </span>
                      <div>
                        <p className="font-extrabold text-white">{row.team}</p>
                        {idx === 0 && (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-amber-300">
                            <Award className="h-2.5 w-2.5" />
                            WWCD Champion
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <p className="text-sm font-black text-emerald-400">
                        {row.total} PTS
                      </p>
                      <p className="text-[10px] text-zinc-400">
                        {row.kills} Kills
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Final Bold CTA */}
            <div
              className={`mt-4 rounded-2xl border border-emerald-400/60 bg-gradient-to-br from-emerald-500/20 via-zinc-950 to-cyan-500/15 p-4 text-center shadow-[0_0_32px_rgba(16,185,129,0.28)] transition-all duration-500 ${
                s4ShowCta
                  ? "translate-y-0 opacity-100"
                  : "translate-y-4 opacity-0"
              }`}
            >
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-zinc-950">
                <Clock className="h-3.5 w-3.5" />
                <span>3 Hours FREE Daily</span>
              </div>
              <p className="mt-2.5 text-lg font-black leading-snug text-white">
                3 Hours FREE Daily • Create Your Lobby at{" "}
                <span className="bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">
                  scrims.site
                </span>
              </p>
              <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                <Zap className="h-3.5 w-3.5 fill-cyan-300" />
                <span>No Excel • No Account Needed for Players</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
