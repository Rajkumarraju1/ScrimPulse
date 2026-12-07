"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  Gamepad2,
  IndianRupee,
  Link2,
  Loader2,
  LogOut,
  QrCode,
  RotateCcw,
  Shield,
  Skull,
  Trash2,
  Trophy,
  Upload,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import {
  DEFAULT_PLACEMENT_POINTS,
  type GameOption,
  type ModeOption,
  type PlacementPointsMap,
  supabase,
  type Tournament,
} from "@/lib/supabase";

const GAMES: GameOption[] = ["Free Fire MAX", "BGMI", "Valorant"];
const MODES: ModeOption[] = ["Squad", "Duo", "Solo"];
const RANKS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"] as const;

export default function CreateTournamentPage() {
  const router = useRouter();

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  // Tournament form state
  const [title, setTitle] = useState("");
  const [game, setGame] = useState<GameOption>("Free Fire MAX");
  const [mode, setMode] = useState<ModeOption>("Squad");
  const [entryFee, setEntryFee] = useState<string>("0");
  const [upiId, setUpiId] = useState("");
  const [qrCodeFile, setQrCodeFile] = useState<File | null>(null);
  const [qrCodePreview, setQrCodePreview] = useState<string | null>(null);
  const [prizePool, setPrizePool] = useState("");
  const [killPoint, setKillPoint] = useState<string>("1");
  const [placementPoints, setPlacementPoints] = useState<PlacementPointsMap>({
    ...DEFAULT_PLACEMENT_POINTS,
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Organizer existing tournaments state
  const [myTournaments, setMyTournaments] = useState<Tournament[]>([]);
  const [completedMap, setCompletedMap] = useState<Record<string, boolean>>({});
  const [loadingTournaments, setLoadingTournaments] = useState(false);
  const [copiedTournamentId, setCopiedTournamentId] = useState<string | null>(
    null
  );
  const [deletingTournamentId, setDeletingTournamentId] = useState<
    string | null
  >(null);
  const [tournamentActionError, setTournamentActionError] = useState<
    string | null
  >(null);

  useEffect(() => {
    let active = true;

    async function loadUser() {
      const {
        data: { user: currentUser },
      } = await supabase.auth.getUser();
      if (active) {
        setUser(currentUser ?? null);
        setAuthLoading(false);
      }
    }

    loadUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setUser(session?.user ?? null);
        setAuthLoading(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (qrCodePreview) {
        URL.revokeObjectURL(qrCodePreview);
      }
    };
  }, [qrCodePreview]);

  useEffect(() => {
    const userId = user?.id;
    if (!userId) return;

    let active = true;

    async function fetchOrganizerTournaments() {
      setLoadingTournaments(true);
      setTournamentActionError(null);
      const { data, error } = await supabase
        .from("tournaments")
        .select("*")
        .eq("organizer_id", userId)
        .order("created_at", { ascending: false });

      if (!active) return;

      if (!error && data) {
        const fetchedTournaments = data as Tournament[];
        const nextCompleted: Record<string, boolean> = {};

        if (fetchedTournaments.length > 0) {
          const tournamentIds = fetchedTournaments.map((t) => t.id);
          const { data: teamRows } = await supabase
            .from("teams")
            .select("tournament_id, placement, kills")
            .in("tournament_id", tournamentIds);

          if (!active) return;

          for (const row of (teamRows ?? []) as {
            tournament_id: string;
            placement: number | null;
            kills: number | null;
          }[]) {
            if (row.placement !== null || (row.kills ?? 0) > 0) {
              nextCompleted[row.tournament_id] = true;
            }
          }
        }

        setMyTournaments(fetchedTournaments);
        setCompletedMap(nextCompleted);
      }
      setLoadingTournaments(false);
    }

    fetchOrganizerTournaments();

    return () => {
      active = false;
    };
  }, [user?.id]);

  async function handleAuthSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthError(null);
    setAuthMessage(null);
    setAuthSubmitting(true);

    try {
      const trimmedEmail = email.trim();
      if (authMode === "login") {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) {
          setAuthError(error.message);
          return;
        }
        setUser(data.user);
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });
        if (error) {
          setAuthError(error.message);
          return;
        }
        if (data.session) {
          setUser(data.user);
        } else {
          setAuthMessage(
            "Account created! Check your email inbox to confirm your address, then log in."
          );
          setAuthMode("login");
        }
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Authentication failed."
      );
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    setUser(null);
    setMyTournaments([]);
    setCompletedMap({});
    setTournamentActionError(null);
    setAuthMessage(null);
    setAuthError(null);
  }

  async function handleCopyTournamentLink(tournamentId: string) {
    const url = `https://scrims.site/t/${tournamentId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedTournamentId(tournamentId);
      setTimeout(() => {
        setCopiedTournamentId((prev) => (prev === tournamentId ? null : prev));
      }, 2000);
    } catch {
      setTournamentActionError("Could not copy link to clipboard.");
    }
  }

  async function handleDeleteTournament(tournament: Tournament) {
    const confirmed = window.confirm(
      `Delete "${tournament.title}"? This will permanently remove the tournament and all registered teams.`
    );
    if (!confirmed) return;

    setTournamentActionError(null);
    setDeletingTournamentId(tournament.id);
    try {
      const { error } = await supabase
        .from("tournaments")
        .delete()
        .eq("id", tournament.id);

      if (error) {
        setTournamentActionError(error.message);
        return;
      }

      setMyTournaments((prev) => prev.filter((item) => item.id !== tournament.id));
      setCompletedMap((prev) => {
        const next = { ...prev };
        delete next[tournament.id];
        return next;
      });
    } catch (err) {
      setTournamentActionError(
        err instanceof Error ? err.message : "Failed to delete tournament."
      );
    } finally {
      setDeletingTournamentId(null);
    }
  }

  function handlePlacementChange(rank: string, rawValue: string) {
    const parsed = Number.parseInt(rawValue, 10);
    setPlacementPoints((prev) => ({
      ...prev,
      [rank]: Number.isNaN(parsed) ? 0 : Math.max(0, parsed),
    }));
  }

  function handleResetPlacementPoints() {
    setPlacementPoints({ ...DEFAULT_PLACEMENT_POINTS });
  }

  function handleQrCodeChange(e: React.ChangeEvent<HTMLInputElement>) {
    setFormError(null);
    const file = e.target.files?.[0] ?? null;

    if (qrCodePreview) {
      URL.revokeObjectURL(qrCodePreview);
      setQrCodePreview(null);
    }

    if (!file) {
      setQrCodeFile(null);
      return;
    }

    if (!file.type.startsWith("image/")) {
      setFormError("Please upload a valid QR image file (PNG, JPG, or WEBP).");
      setQrCodeFile(null);
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setFormError("QR code image must be 5 MB or smaller.");
      setQrCodeFile(null);
      return;
    }

    setQrCodeFile(file);
    setQrCodePreview(URL.createObjectURL(file));
  }

  function handleRemoveQrCode() {
    if (qrCodePreview) {
      URL.revokeObjectURL(qrCodePreview);
      setQrCodePreview(null);
    }
    setQrCodeFile(null);
  }

  const parsedEntryFeePreview = Math.max(
    0,
    Number.parseInt(entryFee, 10) || 0
  );

  async function handleCreateTournament(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError("Please enter a tournament title.");
      return;
    }

    const parsedEntryFee = Math.max(0, Number.parseInt(entryFee, 10) || 0);
    const trimmedUpiId = upiId.trim();
    if (parsedEntryFee > 0 && !trimmedUpiId) {
      setFormError(
        "Please enter your Organizer UPI ID so players know where to pay."
      );
      return;
    }

    setSubmitting(true);
    try {
      const {
        data: { user: currentUser },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !currentUser) {
        setFormError("Your organizer session expired. Please sign in again.");
        setUser(null);
        return;
      }

      const parsedKillPoint = Math.max(0, Number.parseInt(killPoint, 10) || 0);

      let uploadedQrUrl: string | null = null;
      if (parsedEntryFee > 0 && qrCodeFile) {
        const fileExt = qrCodeFile.name.split(".").pop()?.toLowerCase() || "png";
        const uniqueId =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const filePath = `qr/${currentUser.id}/${Date.now()}-${uniqueId}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from("screenshots")
          .upload(filePath, qrCodeFile, {
            cacheControl: "3600",
            upsert: false,
          });

        if (uploadError) {
          setFormError(
            `Failed to upload QR code image: ${uploadError.message}`
          );
          return;
        }

        const { data: urlData } = supabase.storage
          .from("screenshots")
          .getPublicUrl(filePath);
        uploadedQrUrl = urlData.publicUrl;
      }

      const normalizedPlacementPoints: PlacementPointsMap = {};
      for (const rank of RANKS) {
        normalizedPlacementPoints[rank] = Math.max(
          0,
          Number(placementPoints[rank]) || 0
        );
      }

      const { data, error } = await supabase
        .from("tournaments")
        .insert({
          organizer_id: currentUser.id,
          title: trimmedTitle,
          game,
          mode,
          entry_fee: parsedEntryFee,
          prize_pool: prizePool.trim() || null,
          kill_point: parsedKillPoint,
          placement_points: normalizedPlacementPoints,
          upi_id: parsedEntryFee > 0 ? trimmedUpiId : null,
          qr_code_url: parsedEntryFee > 0 ? uploadedQrUrl : null,
        })
        .select("id")
        .single();

      if (error) {
        setFormError(error.message);
        return;
      }

      router.push(`/dashboard/${data.id}`);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to create tournament."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-[#09090b] text-zinc-100">
      <Navbar showCreateCta={false} />

      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-16 -z-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.14),rgba(6,182,212,0.05)_50%,transparent_75%)]"
      />

      <main className="relative z-10 mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        {authLoading ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-8">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
            <p className="text-sm text-zinc-400">Checking organizer session…</p>
          </div>
        ) : !user ? (
          /* Organizer Auth Card */
          <div className="mx-auto max-w-md rounded-2xl border border-zinc-800 bg-zinc-950/90 p-6 shadow-[0_0_50px_rgba(16,185,129,0.08)] sm:p-8">
            <div className="flex items-center gap-2.5 text-xs font-semibold uppercase tracking-widest text-emerald-400">
              <Shield className="h-4 w-4" />
              <span>Organizer Portal</span>
            </div>

            <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">
              {authMode === "login"
                ? "Sign in to host a scrim"
                : "Create organizer account"}
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              Only tournament organizers need an account. Players can register
              with zero sign-up.
            </p>

            {/* Auth Mode Tabs */}
            <div className="mt-6 grid grid-cols-2 rounded-xl border border-zinc-800 bg-zinc-900/70 p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthError(null);
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition-all ${
                  authMode === "login"
                    ? "bg-emerald-500 text-zinc-950 shadow-sm"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signup");
                  setAuthError(null);
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition-all ${
                  authMode === "signup"
                    ? "bg-emerald-500 text-zinc-950 shadow-sm"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Sign Up
              </button>
            </div>

            {authError && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {authMessage && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{authMessage}</span>
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400"
                >
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="organizer@scrims.site"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 transition-colors focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    autoComplete={
                      authMode === "login" ? "current-password" : "new-password"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2.5 pr-10 text-sm text-white placeholder-zinc-500 transition-colors focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-400 hover:text-zinc-200"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 shadow-[0_0_24px_rgba(16,185,129,0.3)] transition-all hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {authSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {authMode === "login"
                        ? "Signing in…"
                        : "Creating account…"}
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      {authMode === "login"
                        ? "Sign In & Continue"
                        : "Create Account"}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        ) : (
          /* Tournament Creator Form */
          <div className="space-y-6">
            <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
                  Signed in as Organizer
                </p>
                <p className="mt-0.5 text-sm font-medium text-zinc-200">
                  {user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center justify-center gap-1.5 self-start rounded-xl border border-zinc-700/80 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:border-zinc-600 hover:text-white sm:self-auto"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>

            {/* Organizer My Tournaments Section */}
            <section
              id="my-tournaments"
              className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    My Tournaments
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Jump back into your active lobbies or share registration
                    links.
                  </p>
                </div>
                <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono text-xs font-semibold text-cyan-300">
                  {myTournaments.length} Total
                </span>
              </div>

              {tournamentActionError && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{tournamentActionError}</span>
                </div>
              )}

              {loadingTournaments ? (
                <div className="mt-4 flex items-center justify-center gap-2 py-6 text-xs text-zinc-400">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                  <span>Loading your tournaments…</span>
                </div>
              ) : myTournaments.length === 0 ? (
                <p className="mt-4 text-xs text-zinc-500">
                  You haven&apos;t launched a tournament yet. Create your first
                  scrim below.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {myTournaments.map((t) => {
                    const isCopied = copiedTournamentId === t.id;
                    const isCompleted = Boolean(completedMap[t.id]);
                    const isDeleting = deletingTournamentId === t.id;
                    return (
                      <div
                        key={t.id}
                        className="flex flex-col gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-sm font-bold text-white sm:text-base">
                              {t.title}
                            </h3>
                            <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                              {t.game} • {t.mode}
                            </span>
                            {isCompleted ? (
                              <span className="rounded-md border border-cyan-500/30 bg-zinc-900 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                                Completed
                              </span>
                            ) : (
                              <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                                Open
                              </span>
                            )}
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
                            <span className="font-mono text-emerald-300">
                              {t.entry_fee === 0
                                ? "Free Entry"
                                : `Entry: ₹${t.entry_fee}`}
                            </span>
                            {t.prize_pool && (
                              <span className="text-amber-300">
                                Prize: {t.prize_pool}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 text-zinc-500">
                              <Calendar className="h-3 w-3" />
                              {new Date(t.created_at).toLocaleDateString()}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyTournamentLink(t.id)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300 sm:flex-initial"
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                                <span className="text-emerald-300">
                                  {isCompleted
                                    ? "Results Link Copied!"
                                    : "Copied!"}
                                </span>
                              </>
                            ) : (
                              <>
                                <Link2 className="h-3.5 w-3.5" />
                                <span>
                                  {isCompleted
                                    ? "Copy Results Link"
                                    : "Copy Registration Link"}
                                </span>
                              </>
                            )}
                          </button>

                          <Link
                            href={`/dashboard/${t.id}`}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 transition-all hover:bg-emerald-400 sm:flex-initial"
                          >
                            <span>Open Dashboard</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>

                          <button
                            type="button"
                            onClick={() => handleDeleteTournament(t)}
                            disabled={isDeleting}
                            aria-label={`Delete ${t.title}`}
                            title="Delete tournament"
                            className="inline-flex items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/10 p-2 text-rose-300 transition-colors hover:border-rose-500/60 hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {isDeleting ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <form
              onSubmit={handleCreateTournament}
              className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 shadow-[0_0_45px_rgba(6,182,212,0.06)] sm:p-8"
            >
              <div className="border-b border-zinc-800/80 pb-5">
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  Create Tournament / Scrim
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Configure your lobby rules and scoring matrix. You can manage
                  slots and points right after creation.
                </p>
              </div>

              {formError && (
                <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="mt-6 space-y-6">
                {/* Title */}
                <div>
                  <label
                    htmlFor="tournament-title"
                    className="mb-2 block text-xs font-semibold uppercase tracking-wider text-zinc-400"
                  >
                    Tournament Title
                  </label>
                  <input
                    id="tournament-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Midnight Booyah Scrims #12"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 px-4 py-3 text-sm text-white placeholder-zinc-500 transition-colors focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                {/* Game & Mode */}
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      <Gamepad2 className="h-3.5 w-3.5 text-cyan-400" />
                      <span>Game</span>
                    </span>
                    <div className="grid grid-cols-1 gap-2">
                      {GAMES.map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setGame(option)}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-all ${
                            game === option
                              ? "border-emerald-500/70 bg-emerald-500/15 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.15)]"
                              : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                          }`}
                        >
                          <span>{option}</span>
                          {game === option && (
                            <span className="h-2 w-2 rounded-full bg-emerald-400" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      <Users className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Mode</span>
                    </span>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-1">
                      {MODES.map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setMode(option)}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-all ${
                            mode === option
                              ? "border-cyan-500/70 bg-cyan-500/15 text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.15)]"
                              : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                          }`}
                        >
                          <span>{option}</span>
                          {mode === option && (
                            <span className="hidden h-2 w-2 rounded-full bg-cyan-400 sm:inline-block" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Entry Fee, Prize Pool, Points per Kill */}
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="entry-fee"
                      className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400"
                    >
                      <IndianRupee className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Entry Fee (₹)</span>
                    </label>
                    <input
                      id="entry-fee"
                      type="number"
                      min={0}
                      step={1}
                      value={entryFee}
                      onChange={(e) => setEntryFee(e.target.value)}
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2.5 font-mono text-sm text-white transition-colors focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prize-pool"
                      className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400"
                    >
                      <Trophy className="h-3.5 w-3.5 text-amber-400" />
                      <span>Prize Pool</span>
                    </label>
                    <input
                      id="prize-pool"
                      type="text"
                      value={prizePool}
                      onChange={(e) => setPrizePool(e.target.value)}
                      placeholder="e.g. ₹1,500"
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 transition-colors focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="kill-point"
                      className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400"
                    >
                      <Skull className="h-3.5 w-3.5 text-cyan-400" />
                      <span>Points per Kill</span>
                    </label>
                    <input
                      id="kill-point"
                      type="number"
                      min={0}
                      step={1}
                      required
                      value={killPoint}
                      onChange={(e) => setKillPoint(e.target.value)}
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2.5 font-mono text-sm text-white transition-colors focus:border-cyan-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Organizer UPI Collection (shown when Entry Fee > 0) */}
                {parsedEntryFeePreview > 0 && (
                  <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.06] p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Wallet className="h-4 w-4 text-emerald-400" />
                        <h2 className="text-sm font-bold text-white">
                          UPI Payment Collection
                        </h2>
                      </div>
                      <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                        Entry: ₹{parsedEntryFeePreview}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">
                      Players will see your UPI ID and QR code on the
                      registration page before uploading their payment
                      screenshot.
                    </p>

                    <div className="mt-4 space-y-4">
                      <div>
                        <label
                          htmlFor="organizer-upi-id"
                          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-300"
                        >
                          Organizer UPI ID{" "}
                          <span className="text-rose-400">*</span>
                        </label>
                        <input
                          id="organizer-upi-id"
                          type="text"
                          required={parsedEntryFeePreview > 0}
                          value={upiId}
                          onChange={(e) => setUpiId(e.target.value)}
                          placeholder="yourname@okaxis or 9876543210@ybl"
                          className="w-full rounded-xl border border-zinc-800 bg-zinc-950/90 px-3.5 py-2.5 font-mono text-sm text-white placeholder-zinc-500 transition-colors focus:border-emerald-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                            <QrCode className="h-3.5 w-3.5 text-cyan-400" />
                            <span>Payment QR Code Image (Optional)</span>
                          </span>
                          {qrCodeFile && (
                            <button
                              type="button"
                              onClick={handleRemoveQrCode}
                              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 transition-colors hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>

                        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-700 bg-zinc-950/70 px-4 py-4 text-center transition-colors hover:border-cyan-500/60">
                          <Upload className="h-5 w-5 text-zinc-400" />
                          <span className="mt-1.5 text-xs font-semibold text-zinc-200 sm:text-sm">
                            {qrCodeFile
                              ? qrCodeFile.name
                              : "Tap to upload GPay / PhonePe / Paytm QR"}
                          </span>
                          <span className="mt-0.5 text-[11px] text-zinc-500">
                            PNG, JPG, or WEBP up to 5 MB
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleQrCodeChange}
                            className="sr-only"
                          />
                        </label>

                        {qrCodePreview && (
                          <div className="mt-3 flex justify-center rounded-xl border border-zinc-800 bg-white p-3">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={qrCodePreview}
                              alt="Uploaded payment QR code preview"
                              className="max-h-48 rounded-md object-contain"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Placement Points Ranks 1–10 */}
                <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-white">
                        Placement Points (Ranks 1–10)
                      </h2>
                      <p className="text-xs text-zinc-400">
                        Pre-filled with standard esports scoring (12 to 1).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetPlacementPoints}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-cyan-500/40 hover:text-cyan-300"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset Standard</span>
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    {RANKS.map((rank) => (
                      <label
                        key={rank}
                        className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 focus-within:border-emerald-500"
                      >
                        <span className="text-xs font-bold text-zinc-400">
                          #{rank}
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          aria-label={`Rank ${rank} placement points`}
                          value={placementPoints[rank] ?? 0}
                          onChange={(e) =>
                            handlePlacementChange(rank, e.target.value)
                          }
                          className="w-12 bg-transparent text-right font-mono text-sm font-semibold text-emerald-300 focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-7 flex flex-col gap-3 border-t border-zinc-800/80 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-zinc-500">
                  Redirects immediately to your tournament dashboard after
                  creation.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-zinc-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] transition-all hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Creating Lobby…</span>
                    </>
                  ) : (
                    <>
                      <span>Launch Tournament</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
