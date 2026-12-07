"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toPng } from "html-to-image";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  Gamepad2,
  Image as ImageIcon,
  IndianRupee,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  RefreshCw,
  Save,
  ShieldCheck,
  Skull,
  Table2,
  Trophy,
  Unlock,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { supabase, type Team, type Tournament } from "@/lib/supabase";

type DashboardTab = "lobby" | "results";
type StatusFilter = "all" | "pending" | "approved" | "rejected";

interface ScoreInput {
  placement: string;
  kills: string;
}

interface ComputedStanding {
  team: Team;
  placement: number | null;
  kills: number;
  placePts: number;
  killPts: number;
  totalPts: number;
}

const RANKS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"] as const;

function buildWhatsAppHref(rawNumber: string, message?: string): string {
  const digits = rawNumber.replace(/\D/g, "");
  if (!digits) return "https://wa.me/";
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return message
    ? `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`
    : `https://wa.me/${normalized}`;
}

async function queryOrganizerDashboard(tournamentId: string): Promise<{
  unauthorized?: boolean;
  tournament?: Tournament;
  teams?: Team[];
  error?: string;
}> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { unauthorized: true };
  }

  const { data: tournamentData, error: tournamentError } = await supabase
    .from("tournaments")
    .select("*")
    .eq("id", tournamentId)
    .single();

  if (tournamentError || !tournamentData) {
    return { error: tournamentError?.message ?? "Tournament not found." };
  }

  const typedTournament = tournamentData as Tournament;
  if (typedTournament.organizer_id !== user.id) {
    return { unauthorized: true };
  }

  const { data: teamsData, error: teamsError } = await supabase
    .from("teams")
    .select("*")
    .eq("tournament_id", tournamentId)
    .order("created_at", { ascending: true });

  if (teamsError) {
    return { error: teamsError.message };
  }

  return {
    tournament: typedTournament,
    teams: (teamsData ?? []) as Team[],
  };
}

function DashboardLoadingFallback() {
  return (
    <div className="mt-6 flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-8">
      <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
      <p className="text-sm text-zinc-400">Verifying organizer access…</p>
    </div>
  );
}

function TournamentDashboardContent() {
  const params = useParams<{ tournamentId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tournamentId = params?.tournamentId;
  const requestedTab = searchParams.get("tab");

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<DashboardTab>("lobby");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [updatingTeamId, setUpdatingTeamId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [copiedRegLink, setCopiedRegLink] = useState(false);
  const [copiedSlots, setCopiedSlots] = useState(false);
  const [previewScreenshot, setPreviewScreenshot] = useState<{
    teamName: string;
    url: string;
  } | null>(null);

  // Match results & points table export state
  const [scoreOverrides, setScoreOverrides] = useState<
    Record<string, ScoreInput>
  >({});
  const [savingResults, setSavingResults] = useState(false);
  const [resultsError, setResultsError] = useState<string | null>(null);
  const [resultsSavedBanner, setResultsSavedBanner] = useState<string | null>(
    null
  );
  const [exportingPng, setExportingPng] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [copiedPayoutTeamId, setCopiedPayoutTeamId] = useState<string | null>(
    null
  );
  const pointsTableRef = useRef<HTMLDivElement | null>(null);

  const applyDashboardResult = useCallback(
    (result: Awaited<ReturnType<typeof queryOrganizerDashboard>>) => {
      if (result.unauthorized) {
        router.replace("/create");
        return;
      }
      if (result.error) {
        setError(result.error);
      } else if (result.tournament) {
        setError(null);
        setTournament(result.tournament);
        setTeams(result.teams ?? []);
      }
    },
    [router]
  );

  useEffect(() => {
    if (!tournamentId) return;
    let active = true;

    async function loadInitial() {
      try {
        const result = await queryOrganizerDashboard(tournamentId);
        if (!active) return;
        applyDashboardResult(result);
        if (
          result.tournament &&
          (requestedTab === "results" ||
            result.tournament.status === "completed")
        ) {
          setActiveTab("results");
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load dashboard."
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadInitial();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        router.replace("/create");
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [applyDashboardResult, requestedTab, router, tournamentId]);

  async function handleRefresh() {
    if (!tournamentId) return;
    setRefreshing(true);
    setError(null);
    setResultsSavedBanner(null);
    try {
      const result = await queryOrganizerDashboard(tournamentId);
      setScoreOverrides({});
      applyDashboardResult(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to refresh dashboard."
      );
    } finally {
      setRefreshing(false);
    }
  }

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const t of teams) {
      if (t.status === "pending") pending += 1;
      else if (t.status === "approved") approved += 1;
      else if (t.status === "rejected") rejected += 1;
    }
    return {
      all: teams.length,
      pending,
      approved,
      rejected,
    };
  }, [teams]);

  const filteredTeams = useMemo(() => {
    if (statusFilter === "all") return teams;
    return teams.filter((team) => team.status === statusFilter);
  }, [statusFilter, teams]);

  const approvedTeams = useMemo(
    () => teams.filter((team) => team.status === "approved"),
    [teams]
  );

  const getScoreInput = useCallback(
    (team: Team): ScoreInput => {
      const override = scoreOverrides[team.id];
      if (override) return override;
      return {
        placement:
          team.placement !== null && team.placement !== undefined
            ? String(team.placement)
            : "",
        kills: String(team.kills ?? 0),
      };
    },
    [scoreOverrides]
  );

  const standings = useMemo<ComputedStanding[]>(() => {
    if (!tournament) return [];

    const rows = approvedTeams.map((team) => {
      const input = getScoreInput(team);
      const trimmedPlacement = input.placement.trim();
      const rawPlacement = trimmedPlacement
        ? Number.parseInt(trimmedPlacement, 10)
        : Number.NaN;
      const placement =
        !Number.isNaN(rawPlacement) && rawPlacement >= 1 && rawPlacement <= 25
          ? rawPlacement
          : null;

      const rawKills = Number.parseInt(input.kills.trim() || "0", 10);
      const kills = Number.isNaN(rawKills) ? 0 : Math.max(0, rawKills);

      const placePts =
        placement !== null
          ? Number(tournament.placement_points?.[String(placement)] ?? 0)
          : 0;
      const killPts = kills * tournament.kill_point;
      const totalPts = placePts + killPts;

      return {
        team,
        placement,
        kills,
        placePts,
        killPts,
        totalPts,
      };
    });

    rows.sort((a, b) => {
      if (b.totalPts !== a.totalPts) return b.totalPts - a.totalPts;
      if (b.placePts !== a.placePts) return b.placePts - a.placePts;
      if (b.kills !== a.kills) return b.kills - a.kills;
      return a.team.team_name.localeCompare(b.team.team_name);
    });

    return rows;
  }, [approvedTeams, getScoreInput, tournament]);

  function handleScoreChange(
    team: Team,
    field: keyof ScoreInput,
    value: string
  ) {
    setResultsSavedBanner(null);
    setResultsError(null);

    let sanitized = value;
    if (field === "placement" && value.trim() !== "") {
      const parsed = Number.parseInt(value, 10);
      if (!Number.isNaN(parsed)) {
        sanitized = String(Math.min(25, Math.max(1, parsed)));
      }
    } else if (field === "kills" && value.trim() !== "") {
      const parsed = Number.parseInt(value, 10);
      if (!Number.isNaN(parsed)) {
        sanitized = String(Math.max(0, parsed));
      }
    }

    setScoreOverrides((prev) => {
      const current = prev[team.id] ?? {
        placement:
          team.placement !== null && team.placement !== undefined
            ? String(team.placement)
            : "",
        kills: String(team.kills ?? 0),
      };
      return {
        ...prev,
        [team.id]: {
          ...current,
          [field]: sanitized,
        },
      };
    });
  }

  async function handleSaveMatchResults() {
    if (approvedTeams.length === 0) return;

    setSavingResults(true);
    setResultsError(null);
    setResultsSavedBanner(null);

    try {
      const updates = approvedTeams.map((team) => {
        const input = getScoreInput(team);
        const trimmedPlacement = input.placement.trim();
        const rawPlacement = trimmedPlacement
          ? Number.parseInt(trimmedPlacement, 10)
          : Number.NaN;
        const placement =
          !Number.isNaN(rawPlacement) && rawPlacement >= 1 && rawPlacement <= 25
            ? rawPlacement
            : null;
        const rawKills = Number.parseInt(input.kills.trim() || "0", 10);
        const kills = Number.isNaN(rawKills) ? 0 : Math.max(0, rawKills);

        return {
          teamId: team.id,
          placement,
          kills,
        };
      });

      const responses = await Promise.all(
        updates.map((u) =>
          supabase
            .from("teams")
            .update({ placement: u.placement, kills: u.kills })
            .eq("id", u.teamId)
        )
      );

      const failed = responses.find((res) => res.error);
      if (failed?.error) {
        setResultsError(failed.error.message);
        return;
      }

      const updateMap = new Map(updates.map((u) => [u.teamId, u]));
      setTeams((prev) =>
        prev.map((team) => {
          const updated = updateMap.get(team.id);
          return updated
            ? { ...team, placement: updated.placement, kills: updated.kills }
            : team;
        })
      );

      const hasScores = updates.some(
        (u) => u.placement !== null || u.kills > 0
      );
      if (hasScores && tournament && tournament.status !== "completed") {
        const { error: statusError } = await supabase
          .from("tournaments")
          .update({ status: "completed" })
          .eq("id", tournament.id);

        if (!statusError) {
          setTournament((prev) =>
            prev ? { ...prev, status: "completed" } : prev
          );
        }
      }

      setResultsSavedBanner(
        `Saved match results for ${updates.length} approved team${
          updates.length === 1 ? "" : "s"
        }.`
      );
    } catch (err) {
      setResultsError(
        err instanceof Error ? err.message : "Failed to save match results."
      );
    } finally {
      setSavingResults(false);
    }
  }

  async function handleDownloadPointsTable() {
    if (!pointsTableRef.current || !tournament) return;

    const node = pointsTableRef.current;
    const scrollParent = node.parentElement;
    const previousScrollLeft = scrollParent ? scrollParent.scrollLeft : 0;

    setExportingPng(true);
    setResultsError(null);

    if (scrollParent) {
      scrollParent.scrollLeft = 0;
    }

    try {
      const dataUrl = await toPng(node, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "#09090b",
        width: node.scrollWidth,
        height: node.scrollHeight,
        style: {
          transform: "none",
          margin: "0",
        },
      });

      const slug =
        tournament.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") ||
        "scrims";
      const link = document.createElement("a");
      link.download = `${slug}-points-table.png`;
      link.href = dataUrl;
      link.click();

      const hasScores = standings.some(
        (row) => row.placement !== null || row.kills > 0
      );
      if (hasScores && tournament.status !== "completed") {
        const { error: statusError } = await supabase
          .from("tournaments")
          .update({ status: "completed" })
          .eq("id", tournament.id);

        if (!statusError) {
          setTournament((prev) =>
            prev ? { ...prev, status: "completed" } : prev
          );
        }
      }
    } catch (err) {
      setResultsError(
        err instanceof Error
          ? `Failed to export PNG: ${err.message}`
          : "Failed to export PNG."
      );
    } finally {
      if (scrollParent) {
        scrollParent.scrollLeft = previousScrollLeft;
      }
      setExportingPng(false);
    }
  }

  async function handleToggleTournamentStatus() {
    if (!tournament) return;
    const nextStatus =
      tournament.status === "completed" ? "open" : "completed";
    setActionError(null);
    setTogglingStatus(true);

    try {
      const { error: updateError } = await supabase
        .from("tournaments")
        .update({ status: nextStatus })
        .eq("id", tournament.id);

      if (updateError) {
        setActionError(updateError.message);
        return;
      }

      setTournament((prev) =>
        prev ? { ...prev, status: nextStatus } : prev
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update tournament status."
      );
    } finally {
      setTogglingStatus(false);
    }
  }

  async function handleCopyPayoutNumber(teamId: string, rawNumber: string) {
    try {
      await navigator.clipboard.writeText(rawNumber);
      setCopiedPayoutTeamId(teamId);
      setTimeout(() => {
        setCopiedPayoutTeamId((prev) => (prev === teamId ? null : prev));
      }, 2000);
    } catch {
      setResultsError("Could not copy captain's number to clipboard.");
    }
  }

  async function handleCopyPublicTournamentLink() {
    if (!tournament) return;
    const url =
      tournament.status === "completed"
        ? `https://scrims.site/t/${tournament.id}`
        : `${window.location.origin}/t/${tournament.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedRegLink(true);
      setTimeout(() => setCopiedRegLink(false), 2000);
    } catch {
      setActionError("Could not copy link to clipboard.");
    }
  }

  async function handleCopyApprovedSlots() {
    if (!tournament || approvedTeams.length === 0) return;
    const lines = approvedTeams.map(
      (team, index) => `Slot ${index + 1}: ${team.team_name}`
    );
    const formatted = `*SCRIMS - ${tournament.title} Confirmed Slots*\n${lines.join(
      "\n"
    )}`;

    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedSlots(true);
      setTimeout(() => setCopiedSlots(false), 2200);
    } catch {
      setActionError("Could not copy slot list to clipboard.");
    }
  }

  async function handleUpdateTeamStatus(
    teamId: string,
    newStatus: "approved" | "rejected"
  ) {
    setActionError(null);
    setUpdatingTeamId(teamId);

    try {
      const { error: updateError } = await supabase
        .from("teams")
        .update({ status: newStatus })
        .eq("id", teamId);

      if (updateError) {
        setActionError(updateError.message);
        return;
      }

      setTeams((prev) =>
        prev.map((team) =>
          team.id === teamId ? { ...team, status: newStatus } : team
        )
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update team status."
      );
    } finally {
      setUpdatingTeamId(null);
    }
  }

  if (loading) {
    return <DashboardLoadingFallback />;
  }

  if (error || !tournament) {
    return (
      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-300">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-semibold">Unable to load organizer dashboard</p>
          <p className="mt-1 text-rose-200/80">
            {error ?? "Tournament not found."}
          </p>
        </div>
      </div>
    );
  }

  const filterTabs: { key: StatusFilter; label: string; count: number }[] = [
    { key: "all", label: "All", count: counts.all },
    { key: "pending", label: "Pending", count: counts.pending },
    { key: "approved", label: "Approved", count: counts.approved },
    { key: "rejected", label: "Rejected", count: counts.rejected },
  ];

  return (
    <div className="mt-5 space-y-6">
      {/* Top Action & Tournament Header */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 shadow-[0_0_40px_rgba(16,185,129,0.07)] sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Organizer Dashboard
              </span>
              <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-xs font-semibold text-cyan-300">
                {tournament.game} • {tournament.mode}
              </span>
              {tournament.status === "completed" ? (
                <span className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-cyan-300">
                  Completed
                </span>
              ) : (
                <span className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                  Registration Open
                </span>
              )}
            </div>

            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {tournament.title}
            </h1>
          </div>

          {/* Primary Share & Export Actions */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap lg:justify-end">
            <button
              type="button"
              onClick={handleCopyPublicTournamentLink}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-zinc-950 shadow-[0_0_24px_rgba(16,185,129,0.3)] transition-all hover:bg-emerald-400 active:scale-[0.98]"
            >
              {copiedRegLink ? (
                <>
                  <Check className="h-4 w-4 stroke-[2.5]" />
                  <span>
                    {tournament.status === "completed"
                      ? "Results Link Copied!"
                      : "Registration Link Copied!"}
                  </span>
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4" />
                  <span>
                    {tournament.status === "completed"
                      ? "Copy Results Link"
                      : "Copy Registration Link"}
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopyApprovedSlots}
              disabled={approvedTeams.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-sm font-semibold text-cyan-300 transition-all hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {copiedSlots ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Copied {approvedTeams.length} Slots!</span>
                </>
              ) : (
                <>
                  <ClipboardList className="h-4 w-4" />
                  <span>
                    Copy Approved Slot List ({approvedTeams.length})
                  </span>
                </>
              )}
            </button>

            <Link
              href={`/t/${tournament.id}`}
              target="_blank"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-xs font-semibold text-zinc-300 transition-colors hover:border-zinc-700 hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>
                {tournament.status === "completed"
                  ? "Public Results"
                  : "Public Form"}
              </span>
            </Link>

            <button
              type="button"
              onClick={handleToggleTournamentStatus}
              disabled={togglingStatus}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-900 px-3.5 py-2.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-50"
            >
              {togglingStatus ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : tournament.status === "completed" ? (
                <Unlock className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-amber-400" />
              )}
              <span>
                {tournament.status === "completed"
                  ? "Reopen Registration"
                  : "Mark Completed"}
              </span>
            </button>
          </div>
        </div>

        {/* Tournament Stats Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500">
              <Gamepad2 className="h-3.5 w-3.5 text-cyan-400" />
              <span>Mode</span>
            </div>
            <p className="mt-1 text-sm font-bold text-white">
              {tournament.mode}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500">
              <IndianRupee className="h-3.5 w-3.5 text-emerald-400" />
              <span>Entry Fee</span>
            </div>
            <p className="mt-1 font-mono text-sm font-bold text-white">
              {tournament.entry_fee === 0 ? "Free" : `₹${tournament.entry_fee}`}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              <span>Prize Pool</span>
            </div>
            <p className="mt-1 text-sm font-bold text-white">
              {tournament.prize_pool || "TBD"}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500">
              <Skull className="h-3.5 w-3.5 text-cyan-400" />
              <span>Kill Point</span>
            </div>
            <p className="mt-1 font-mono text-sm font-bold text-cyan-300">
              {tournament.kill_point} pt / kill
            </p>
          </div>

          <div className="col-span-2 rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-3 sm:col-span-1">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500">
              <Users className="h-3.5 w-3.5 text-emerald-400" />
              <span>Registered</span>
            </div>
            <p className="mt-1 font-mono text-sm font-bold text-emerald-300">
              {counts.approved} / {counts.all} approved
            </p>
          </div>
        </div>
      </section>

      {/* Top Dashboard Tabs */}
      <div
        role="tablist"
        aria-label="Organizer dashboard sections"
        className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "lobby"}
          onClick={() => setActiveTab("lobby")}
          className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold transition-all sm:text-sm ${
            activeTab === "lobby"
              ? "bg-emerald-500 text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.28)]"
              : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Lobby &amp; Registrations</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "results"}
          onClick={() => setActiveTab("results")}
          className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold transition-all sm:text-sm ${
            activeTab === "results"
              ? "bg-cyan-400 text-zinc-950 shadow-[0_0_20px_rgba(34,211,238,0.28)]"
              : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
          }`}
        >
          <Table2 className="h-4 w-4" />
          <span>Points Table &amp; Results</span>
        </button>
      </div>

      {activeTab === "lobby" ? (
        <>
          {/* Registrations Management Section */}
          <section className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-zinc-800/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">
              Team Registrations
            </h2>
            <p className="text-xs text-zinc-400">
              Review payment screenshots, verify rosters, and approve slots.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-1.5 self-start rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:border-zinc-700 hover:text-white disabled:opacity-60 sm:self-auto"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>

        {/* Status Filter Pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                  active
                    ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                    : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] ${
                    active
                      ? "bg-emerald-500/20 text-emerald-200"
                      : "bg-zinc-800 text-zinc-400"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {actionError && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Team List */}
        {filteredTeams.length === 0 ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 px-6 py-12 text-center">
            <Users className="h-8 w-8 text-zinc-600" />
            <p className="mt-3 text-sm font-semibold text-zinc-300">
              {teams.length === 0
                ? "No squads registered yet"
                : `No ${statusFilter} teams`}
            </p>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              {teams.length === 0
                ? "Copy the registration link above and drop it in your WhatsApp or Discord lobby group."
                : "Switch status filters above to see other registered teams."}
            </p>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {filteredTeams.map((team) => {
              const isUpdating = updatingTeamId === team.id;
              const statusBadgeClass =
                team.status === "approved"
                  ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                  : team.status === "rejected"
                    ? "border-rose-500/30 bg-rose-500/15 text-rose-300"
                    : "border-amber-500/30 bg-amber-500/15 text-amber-300";

              return (
                <article
                  key={team.id}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-4 transition-colors hover:border-zinc-700"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-white">
                          {team.team_name}
                        </h3>
                        <a
                          href={buildWhatsAppHref(team.captain_whatsapp)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 transition-colors hover:text-cyan-200"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span className="font-mono">
                            {team.captain_whatsapp}
                          </span>
                          <ExternalLink className="h-3 w-3 opacity-70" />
                        </a>
                      </div>

                      <span
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${statusBadgeClass}`}
                      >
                        {team.status}
                      </span>
                    </div>

                    {/* Player Roster */}
                    <div className="mt-3.5 rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        Roster ({Array.isArray(team.players) ? team.players.length : 0})
                      </p>
                      <div className="mt-2 space-y-1.5">
                        {Array.isArray(team.players) &&
                        team.players.length > 0 ? (
                          team.players.map((player, idx) => (
                            <div
                              key={`${team.id}-p-${idx}`}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="truncate font-medium text-zinc-200">
                                {idx + 1}. {player.ign}
                              </span>
                              <span className="shrink-0 rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
                                {player.uid}
                              </span>
                            </div>
                          ))
                        ) : (
                          <p className="text-xs text-zinc-500">
                            No roster entries
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Screenshot & Approve/Reject Footer */}
                  <div className="mt-4 space-y-2.5 border-t border-zinc-800/80 pt-3">
                    {team.payment_screenshot_url ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewScreenshot({
                            teamName: team.team_name,
                            url: team.payment_screenshot_url!,
                          })
                        }
                        className="flex w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300"
                      >
                        <span className="inline-flex items-center gap-2">
                          <ImageIcon className="h-4 w-4 text-cyan-400" />
                          <span>View Payment Screenshot</span>
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          Preview
                        </span>
                      </button>
                    ) : (
                      <div className="rounded-xl border border-zinc-800/60 bg-zinc-950/40 px-3 py-2 text-xs text-zinc-500">
                        No payment screenshot uploaded
                      </div>
                    )}

                    {tournament.status === "completed" ? (
                      <div className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2.5 text-xs font-medium text-zinc-400">
                        <Lock className="h-3.5 w-3.5 text-zinc-500" />
                        <span>Roster Locked • Reopen registration to edit</span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={isUpdating || team.status === "approved"}
                          onClick={() =>
                            handleUpdateTeamStatus(team.id, "approved")
                          }
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-bold text-zinc-950 transition-all hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {isUpdating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {team.status === "approved"
                              ? "Approved"
                              : "Approve"}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={isUpdating || team.status === "rejected"}
                          onClick={() =>
                            handleUpdateTeamStatus(team.id, "rejected")
                          }
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs font-bold text-rose-300 transition-all hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {isUpdating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {team.status === "rejected"
                              ? "Rejected"
                              : "Reject"}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Compact Scoring Matrix Reference */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
          Placement Points Matrix (Ranks 1–10)
        </h2>
        <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-10">
          {RANKS.map((rank) => (
            <div
              key={rank}
              className="flex flex-col items-center rounded-lg border border-zinc-800 bg-zinc-950/80 py-2"
            >
              <span className="text-[10px] font-semibold text-zinc-500">
                #{rank}
              </span>
              <span className="font-mono text-xs font-bold text-emerald-400">
                {tournament.placement_points?.[rank] ?? 0}
              </span>
            </div>
          ))}
        </div>
      </section>
        </>
      ) : (
        <div className="space-y-6">
          {/* Match Score Input & Live Auto-Calculator */}
          <section className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 sm:p-6">
            <div className="flex flex-col gap-3 border-b border-zinc-800/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">
                  Match Score Input &amp; Live Standings
                </h2>
                <p className="text-xs text-zinc-400">
                  Enter Rank (1–25) and Kills for each approved squad. Standings
                  auto-sort live.
                </p>
              </div>

              <button
                type="button"
                onClick={handleSaveMatchResults}
                disabled={savingResults || approvedTeams.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-zinc-950 shadow-[0_0_24px_rgba(16,185,129,0.3)] transition-all hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {savingResults ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving Results…</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    <span>Save Match Results</span>
                  </>
                )}
              </button>
            </div>

            {resultsError && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{resultsError}</span>
              </div>
            )}

            {resultsSavedBanner && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{resultsSavedBanner}</span>
              </div>
            )}

            {standings.length === 0 ? (
              <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 px-6 py-12 text-center">
                <Trophy className="h-8 w-8 text-zinc-600" />
                <p className="mt-3 text-sm font-semibold text-zinc-300">
                  No approved teams yet
                </p>
                <p className="mt-1 max-w-sm text-xs text-zinc-500">
                  Approve teams in the &ldquo;Lobby &amp; Registrations&rdquo;
                  tab first to enter match placements and kills.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-2.5">
                {standings.map((row, index) => {
                  const input = getScoreInput(row.team);
                  const liveRank = index + 1;
                  return (
                    <div
                      key={row.team.id}
                      className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-3.5 sm:grid-cols-12 sm:items-center"
                    >
                      <div className="flex items-center gap-3 sm:col-span-4">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${
                            liveRank === 1
                              ? "border border-amber-400/50 bg-amber-500/20 text-amber-300"
                              : liveRank === 2
                                ? "border border-zinc-300/40 bg-zinc-300/15 text-zinc-200"
                                : liveRank === 3
                                  ? "border border-orange-400/40 bg-orange-500/15 text-orange-300"
                                  : "border border-zinc-800 bg-zinc-950 text-zinc-400"
                          }`}
                        >
                          #{liveRank}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">
                            {row.team.team_name}
                          </p>
                          <p className="font-mono text-[11px] text-zinc-500">
                            Place: {row.placePts} • Kill: {row.killPts}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 sm:col-span-5">
                        <label className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 focus-within:border-emerald-500">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                            Rank
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={25}
                            step={1}
                            placeholder="—"
                            aria-label={`Rank for ${row.team.team_name}`}
                            value={input.placement}
                            onChange={(e) =>
                              handleScoreChange(
                                row.team,
                                "placement",
                                e.target.value
                              )
                            }
                            className="w-14 bg-transparent text-right font-mono text-sm font-bold text-white placeholder-zinc-600 focus:outline-none"
                          />
                        </label>

                        <label className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 focus-within:border-cyan-500">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                            Kills
                          </span>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            aria-label={`Kills for ${row.team.team_name}`}
                            value={input.kills}
                            onChange={(e) =>
                              handleScoreChange(
                                row.team,
                                "kills",
                                e.target.value
                              )
                            }
                            className="w-14 bg-transparent text-right font-mono text-sm font-bold text-cyan-300 focus:outline-none"
                          />
                        </label>
                      </div>

                      <div className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-3 py-2 sm:col-span-3 sm:justify-end sm:gap-3">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                          Total
                        </span>
                        <span className="font-mono text-base font-extrabold text-emerald-400">
                          {row.totalPts} pts
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Esports Points Table Graphic & PNG Export */}
          <section className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 sm:p-6">
            <div className="flex flex-col gap-3 border-b border-zinc-800/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">
                  Broadcast Points Table Graphic
                </h2>
                <p className="text-xs text-zinc-400">
                  Fixed 800px broadcast canvas for crisp WhatsApp, Instagram,
                  and Discord sharing.
                </p>
              </div>

              <button
                type="button"
                onClick={handleDownloadPointsTable}
                disabled={exportingPng || standings.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-bold text-zinc-950 shadow-[0_0_24px_rgba(34,211,238,0.3)] transition-all hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {exportingPng ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Exporting PNG…</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>Download Points Table (PNG)</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-5 overflow-x-auto pb-2">
              <div
                id="points-table-export"
                ref={pointsTableRef}
                style={{ width: "800px", minWidth: "800px" }}
                className="mx-0 w-[800px] min-w-[800px] overflow-hidden rounded-2xl border border-zinc-800 bg-[#09090b] text-zinc-100 shadow-2xl"
              >
                {/* Neon Top Bar */}
                <div className="h-2 w-full bg-gradient-to-r from-emerald-500 via-cyan-400 to-emerald-500" />

                {/* Broadcast Header */}
                <div className="relative border-b border-zinc-800/90 bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.18),rgba(6,182,212,0.06)_45%,transparent_75%)] px-8 py-6">
                  <div className="flex items-start justify-between gap-6">
                    <div>
                      <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/logo-mark.png"
                          alt="Scrims"
                          className="h-5 w-5 rounded object-cover"
                        />
                        <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-emerald-300">
                          Scrims
                        </span>
                      </div>

                      <h3 className="mt-3 text-3xl font-black uppercase tracking-tight text-white">
                        {tournament.title}
                      </h3>
                      <p className="mt-1 text-sm font-semibold tracking-wide text-cyan-300">
                        {tournament.game} • {tournament.mode} • Official Points
                        Table
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-2 text-right">
                      <div className="rounded-xl border border-zinc-800 bg-zinc-900/90 px-4 py-2">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                          Scoring
                        </p>
                        <p className="font-mono text-sm font-bold text-emerald-400">
                          {tournament.kill_point} PT / KILL
                        </p>
                      </div>
                      {tournament.prize_pool && (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-1.5">
                          <span className="text-xs font-bold text-amber-300">
                            Prize: {tournament.prize_pool}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Standings Table */}
                <div className="px-8 py-6">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-zinc-800 text-[11px] font-bold uppercase tracking-[0.15em] text-zinc-400">
                        <th className="w-20 py-3 pl-4">#</th>
                        <th className="py-3">Team Name</th>
                        <th className="w-28 py-3 text-right">Kills</th>
                        <th className="w-32 py-3 text-right">Place Pts</th>
                        <th className="w-36 py-3 pr-4 text-right text-emerald-400">
                          Total Pts
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70">
                      {standings.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="py-10 text-center text-sm text-zinc-500"
                          >
                            Approve teams to generate the points table.
                          </td>
                        </tr>
                      ) : (
                        standings.map((row, index) => {
                          const rank = index + 1;
                          const rowHighlight =
                            rank === 1
                              ? "bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-transparent border-l-4 border-l-amber-400"
                              : rank === 2
                                ? "bg-gradient-to-r from-zinc-300/15 via-zinc-300/5 to-transparent border-l-4 border-l-zinc-300"
                                : rank === 3
                                  ? "bg-gradient-to-r from-orange-500/18 via-orange-500/5 to-transparent border-l-4 border-l-orange-400"
                                  : index % 2 === 0
                                    ? "bg-zinc-950"
                                    : "bg-zinc-900/40";

                          const rankBadgeClass =
                            rank === 1
                              ? "bg-amber-400 text-zinc-950"
                              : rank === 2
                                ? "bg-zinc-200 text-zinc-950"
                                : rank === 3
                                  ? "bg-orange-400 text-zinc-950"
                                  : "bg-zinc-800 text-zinc-300";

                          return (
                            <tr key={row.team.id} className={rowHighlight}>
                              <td className="py-3.5 pl-4">
                                <span
                                  className={`inline-flex h-7 w-7 items-center justify-center rounded-lg font-mono text-xs font-black ${rankBadgeClass}`}
                                >
                                  {rank}
                                </span>
                              </td>
                              <td className="py-3.5">
                                <div className="flex items-center gap-2.5">
                                  <span className="text-base font-extrabold tracking-tight text-white">
                                    {row.team.team_name}
                                  </span>
                                  {row.placement === 1 && (
                                    <span className="rounded border border-amber-400/40 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                                      #1 WWCD
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 text-right font-mono text-base font-bold text-cyan-300">
                                {row.kills}
                              </td>
                              <td className="py-3.5 text-right font-mono text-base font-bold text-zinc-300">
                                {row.placePts}
                              </td>
                              <td className="py-3.5 pr-4 text-right font-mono text-lg font-black text-emerald-400">
                                {row.totalPts}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Conditional Free-Tier Footer */}
                {!tournament.is_pro && (
                  <div className="flex items-center justify-between border-t border-zinc-800/90 bg-zinc-950 px-8 py-3.5">
                    <span className="text-xs font-semibold tracking-wide text-zinc-400">
                      Powered by Scrims • scrims.site
                    </span>
                    <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-emerald-400">
                      #GGWP
                    </span>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Private Winner Payouts (Host Only) */}
          {standings.some(
            (row) => row.placement !== null || row.kills > 0
          ) && (
            <section className="rounded-2xl border border-emerald-500/30 bg-zinc-950/90 p-5 shadow-[0_0_35px_rgba(16,185,129,0.06)] sm:p-6">
              <div className="flex flex-col gap-2 border-b border-zinc-800/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Wallet className="h-4.5 w-4.5 text-emerald-400" />
                    <h2 className="text-lg font-bold text-white">
                      Winner Payouts (Host Only)
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    Contact top-ranked captains privately to send prize money.
                    Never exposed on public tournament pages.
                  </p>
                </div>

                <span className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-300">
                  <Lock className="h-3 w-3 text-emerald-400" />
                  Private to Host
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {standings.slice(0, 3).map((row, index) => {
                  const rank = index + 1;
                  const isCopied = copiedPayoutTeamId === row.team.id;
                  const payoutMessage = `Congrats ${row.team.team_name}! You finished #${rank} in ${tournament.title} (${row.totalPts} pts). Please send your UPI ID or QR code here to receive your prize money!`;
                  const rankBadgeClass =
                    rank === 1
                      ? "border border-amber-400/50 bg-amber-400/20 text-amber-300"
                      : rank === 2
                        ? "border border-zinc-300/40 bg-zinc-300/15 text-zinc-200"
                        : "border border-orange-400/45 bg-orange-500/15 text-orange-300";

                  return (
                    <div
                      key={row.team.id}
                      className="flex flex-col gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-black ${rankBadgeClass}`}
                        >
                          #{rank}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-sm font-bold text-white sm:text-base">
                              {row.team.team_name}
                            </h3>
                            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                              {row.totalPts} pts
                            </span>
                          </div>
                          <p className="mt-0.5 font-mono text-xs text-cyan-300">
                            {row.team.captain_whatsapp}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row sm:shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyPayoutNumber(
                              row.team.id,
                              row.team.captain_whatsapp
                            )
                          }
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300"
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              <span className="text-emerald-300">Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy Number</span>
                            </>
                          )}
                        </button>

                        <a
                          href={buildWhatsAppHref(
                            row.team.captain_whatsapp,
                            payoutMessage
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 shadow-[0_0_18px_rgba(16,185,129,0.22)] transition-all hover:bg-emerald-400"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>Message on WhatsApp</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Payment Screenshot Lightbox Modal */}
      {previewScreenshot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Payment screenshot for ${previewScreenshot.teamName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setPreviewScreenshot(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                  Payment Proof
                </p>
                <h3 className="text-sm font-bold text-white">
                  {previewScreenshot.teamName}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewScreenshot.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewScreenshot(null)}
                  aria-label="Close screenshot preview"
                  className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-3 flex max-h-[70vh] items-center justify-center overflow-auto rounded-xl border border-zinc-800 bg-zinc-900/50 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewScreenshot.url}
                alt={`Payment screenshot for ${previewScreenshot.teamName}`}
                className="max-h-[65vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TournamentDashboardPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-zinc-100">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/create"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 transition-colors hover:text-emerald-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Create Another Tournament</span>
          </Link>
        </div>

        <Suspense fallback={<DashboardLoadingFallback />}>
          <TournamentDashboardContent />
        </Suspense>
      </main>
    </div>
  );
}
