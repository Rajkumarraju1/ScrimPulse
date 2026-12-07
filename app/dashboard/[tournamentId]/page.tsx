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
  ImagePlus,
  IndianRupee,
  Link2,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Skull,
  Sparkles,
  Table2,
  Trophy,
  Unlock,
  Upload,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { PlanStatusBadge } from "@/components/PlanStatusBadge";
import { UpgradeModal } from "@/components/UpgradeModal";
import {
  isTimestampFromToday,
  useOrganizerSubscription,
} from "@/lib/subscription";
import {
  computeOverallStandings,
  computeSingleMatchStandings,
  formatMatchPillLabel,
  formatOverallMapLineup,
  getMapPresetsForGame,
  getMatchLabel,
  mergeAndCleanMatchLabels,
  parseKillsValue,
  parsePlacementValue,
  resolveMatchScoreForTeam,
  type ScoreOverrideInput,
} from "@/lib/scoring";
import {
  type MatchScore,
  supabase,
  type Team,
  type Tournament,
} from "@/lib/supabase";

type DashboardTab = "lobby" | "results";
type StatusFilter = "all" | "pending" | "approved" | "rejected";
type MatchView = number | "overall";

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
  userEmail?: string;
  tournament?: Tournament;
  teams?: Team[];
  matchScores?: MatchScore[];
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

  const [{ data: teamsData, error: teamsError }, { data: matchScoresData }] =
    await Promise.all([
      supabase
        .from("teams")
        .select("*")
        .eq("tournament_id", tournamentId)
        .order("created_at", { ascending: true }),
      supabase
        .from("match_scores")
        .select("*")
        .eq("tournament_id", tournamentId)
        .order("match_number", { ascending: true }),
    ]);

  if (teamsError) {
    return { error: teamsError.message };
  }

  return {
    userEmail: user.email ?? "",
    tournament: typedTournament,
    teams: (teamsData ?? []) as Team[],
    matchScores: (matchScoresData ?? []) as MatchScore[],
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
  const [organizerEmail, setOrganizerEmail] = useState("");
  const [teams, setTeams] = useState<Team[]>([]);
  const [matchScores, setMatchScores] = useState<MatchScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<DashboardTab>("lobby");
  const [selectedMatchView, setSelectedMatchView] = useState<MatchView>(1);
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
  const [scoreOverridesByMatch, setScoreOverridesByMatch] = useState<
    Record<number, Record<string, ScoreOverrideInput>>
  >({});
  const [matchLabelOverrides, setMatchLabelOverrides] = useState<
    Record<number, string>
  >({});
  const [savingResults, setSavingResults] = useState(false);
  const [addingMatch, setAddingMatch] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [resultsError, setResultsError] = useState<string | null>(null);
  const [resultsSavedBanner, setResultsSavedBanner] = useState<string | null>(
    null
  );
  const [exportingPng, setExportingPng] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [copiedPayoutTeamId, setCopiedPayoutTeamId] = useState<string | null>(
    null
  );
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string | null>(null);
  const [upgradeDefaultPlan, setUpgradeDefaultPlan] = useState<"starter" | "pro">(
    "pro"
  );
  const pointsTableRef = useRef<HTMLDivElement | null>(null);

  const subscription = useOrganizerSubscription(tournament?.organizer_id);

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
        setOrganizerEmail(result.userEmail ?? "");
        setTournament(result.tournament);
        setTeams(result.teams ?? []);
        setMatchScores(result.matchScores ?? []);
      }
    },
    [router]
  );

  // Auto-heal free hosting window when opening a tournament created today
  const {
    loading: subLoading,
    effectivePlan: subEffectivePlan,
    dailyFreeStartedAt: subStartedAt,
    startDailyFreeWindow: startSubFreeWindow,
  } = subscription;

  useEffect(() => {
    if (
      !tournament ||
      subLoading ||
      subEffectivePlan !== "free" ||
      subStartedAt
    ) {
      return;
    }
    if (!isTimestampFromToday(tournament.created_at)) return;

    void startSubFreeWindow(tournament.created_at);
  }, [
    tournament,
    subLoading,
    subEffectivePlan,
    subStartedAt,
    startSubFreeWindow,
  ]);

  // Sync tournament.is_pro when the organizer holds an active Scrims Pro plan
  useEffect(() => {
    if (
      !tournament ||
      tournament.is_pro ||
      subscription.loading ||
      subscription.effectivePlan !== "pro"
    ) {
      return;
    }

    let active = true;
    async function syncProFlag() {
      const { error: proError } = await supabase
        .from("tournaments")
        .update({ is_pro: true })
        .eq("id", tournament!.id);
      if (!proError && active) {
        setTournament((prev) => (prev ? { ...prev, is_pro: true } : prev));
      }
    }
    void syncProFlag();

    return () => {
      active = false;
    };
  }, [
    tournament,
    subscription.loading,
    subscription.effectivePlan,
  ]);

  useEffect(() => {
    if (!tournamentId) return;
    let active = true;

    async function loadInitial() {
      try {
        const result = await queryOrganizerDashboard(tournamentId);
        if (!active) return;
        applyDashboardResult(result);
        if (result.tournament) {
          const matchesCount = Math.max(1, result.tournament.total_matches ?? 1);
          if (
            requestedTab === "results" ||
            result.tournament.status === "completed"
          ) {
            setActiveTab("results");
            if (matchesCount > 1 && result.tournament.status === "completed") {
              setSelectedMatchView("overall");
            }
          }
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
      setScoreOverridesByMatch({});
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

  const totalMatches = useMemo(() => {
    const fromTournament = tournament?.total_matches ?? 1;
    const fromScores = matchScores.reduce(
      (max, row) => Math.max(max, row.match_number),
      1
    );
    return Math.max(1, fromTournament, fromScores);
  }, [matchScores, tournament?.total_matches]);

  const activeMatchNumber =
    typeof selectedMatchView === "number" ? selectedMatchView : 1;

  const getScoreInput = useCallback(
    (team: Team, matchNumber: number): ScoreOverrideInput => {
      const override = scoreOverridesByMatch[matchNumber]?.[team.id];
      if (override) return override;
      const resolved = resolveMatchScoreForTeam(team, matchNumber, matchScores);
      return {
        placement:
          resolved.placement !== null ? String(resolved.placement) : "",
        kills: String(resolved.kills),
      };
    },
    [matchScores, scoreOverridesByMatch]
  );

  const standings = useMemo(() => {
    if (!tournament) return [];
    return computeSingleMatchStandings(
      approvedTeams,
      tournament.placement_points,
      tournament.kill_point,
      activeMatchNumber,
      matchScores,
      scoreOverridesByMatch[activeMatchNumber]
    );
  }, [
    activeMatchNumber,
    approvedTeams,
    matchScores,
    scoreOverridesByMatch,
    tournament,
  ]);

  const overallStandings = useMemo(() => {
    if (!tournament) return [];
    return computeOverallStandings(
      approvedTeams,
      tournament.placement_points,
      tournament.kill_point,
      totalMatches,
      matchScores,
      scoreOverridesByMatch
    );
  }, [
    approvedTeams,
    matchScores,
    scoreOverridesByMatch,
    totalMatches,
    tournament,
  ]);

  const hasAnySavedResults = useMemo(() => {
    return (
      matchScores.some(
        (row) => row.placement !== null || (row.kills ?? 0) > 0
      ) ||
      approvedTeams.some(
        (team) => team.placement !== null || (team.kills ?? 0) > 0
      )
    );
  }, [approvedTeams, matchScores]);

  const effectiveMatchLabels = useMemo(
    () =>
      mergeAndCleanMatchLabels(tournament?.match_labels, matchLabelOverrides),
    [matchLabelOverrides, tournament?.match_labels]
  );

  const mapPresets = useMemo(
    () => (tournament ? getMapPresetsForGame(tournament.game) : []),
    [tournament]
  );

  function getMatchMapInput(matchNumber: number): string {
    if (Object.prototype.hasOwnProperty.call(matchLabelOverrides, matchNumber)) {
      return matchLabelOverrides[matchNumber] ?? "";
    }
    return getMatchLabel(tournament?.match_labels, matchNumber);
  }

  function handleMatchMapInputChange(matchNumber: number, value: string) {
    setResultsError(null);
    setMatchLabelOverrides((prev) => ({
      ...prev,
      [matchNumber]: value.slice(0, 32),
    }));
  }

  async function persistMatchLabels(
    draftsOverride?: Record<number, string>
  ): Promise<boolean> {
    if (!tournament) return true;
    const activeDrafts = draftsOverride ?? matchLabelOverrides;
    if (Object.keys(activeDrafts).length === 0) return true;

    const cleaned = mergeAndCleanMatchLabels(
      tournament.match_labels,
      activeDrafts
    );
    const currentPersisted = mergeAndCleanMatchLabels(
      tournament.match_labels,
      {}
    );

    const hasChanged =
      JSON.stringify(cleaned) !== JSON.stringify(currentPersisted);
    if (!hasChanged) {
      setMatchLabelOverrides({});
      return true;
    }

    const { error: labelError } = await supabase
      .from("tournaments")
      .update({ match_labels: cleaned })
      .eq("id", tournament.id);

    if (labelError) {
      setResultsError(labelError.message);
      return false;
    }

    setTournament((prev) =>
      prev ? { ...prev, match_labels: cleaned } : prev
    );
    setMatchLabelOverrides({});
    return true;
  }

  async function handleSelectMapPreset(matchNumber: number, preset: string) {
    const currentValue = getMatchMapInput(matchNumber).trim();
    const nextValue = currentValue === preset ? "" : preset;
    const nextDrafts = {
      ...matchLabelOverrides,
      [matchNumber]: nextValue,
    };
    setMatchLabelOverrides(nextDrafts);
    await persistMatchLabels(nextDrafts);
  }

  const payoutWinners = useMemo(() => {
    if (totalMatches > 1 || selectedMatchView === "overall") {
      return overallStandings.slice(0, 3).map((row) => ({
        team: row.team,
        totalPts: row.overallPts,
      }));
    }
    return standings.slice(0, 3).map((row) => ({
      team: row.team,
      totalPts: row.totalPts,
    }));
  }, [overallStandings, selectedMatchView, standings, totalMatches]);

  function handleScoreChange(
    team: Team,
    matchNumber: number,
    field: keyof ScoreOverrideInput,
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

    setScoreOverridesByMatch((prev) => {
      const matchOverrides = prev[matchNumber] ?? {};
      const current = matchOverrides[team.id] ?? getScoreInput(team, matchNumber);
      return {
        ...prev,
        [matchNumber]: {
          ...matchOverrides,
          [team.id]: {
            ...current,
            [field]: sanitized,
          },
        },
      };
    });
  }

  async function handleAddMatch() {
    if (!tournament) return;
    if (!subscription.loading && !subscription.hasProFeatures) {
      setUpgradeDefaultPlan("pro");
      setUpgradeReason(
        "Multi-match lobbies (+ Add Match) are included in Scrims Pro (₹399/mo). Upgrade via UPI to unlock multi-match standings, custom logos, and watermark-free PNG exports."
      );
      setUpgradeModalOpen(true);
      return;
    }
    const nextMatchCount = totalMatches + 1;
    setAddingMatch(true);
    setResultsError(null);
    setResultsSavedBanner(null);

    try {
      const { error: updateError } = await supabase
        .from("tournaments")
        .update({ total_matches: nextMatchCount })
        .eq("id", tournament.id);

      if (updateError) {
        setResultsError(updateError.message);
        return;
      }

      setTournament((prev) =>
        prev ? { ...prev, total_matches: nextMatchCount } : prev
      );
      setSelectedMatchView(nextMatchCount);
    } catch (err) {
      setResultsError(
        err instanceof Error ? err.message : "Failed to add a new match."
      );
    } finally {
      setAddingMatch(false);
    }
  }

  async function handleSaveMatchResults() {
    if (!tournament || approvedTeams.length === 0) return;
    if (typeof selectedMatchView !== "number") return;

    const matchNumber = selectedMatchView;
    setSavingResults(true);
    setResultsError(null);
    setResultsSavedBanner(null);

    try {
      const updates = approvedTeams.map((team) => {
        const input = getScoreInput(team, matchNumber);
        const placement = parsePlacementValue(input.placement);
        const kills = parseKillsValue(input.kills);

        return {
          tournament_id: tournament.id,
          team_id: team.id,
          match_number: matchNumber,
          placement,
          kills,
        };
      });

      const { data: upsertedRows, error: upsertError } = await supabase
        .from("match_scores")
        .upsert(updates, {
          onConflict: "tournament_id,team_id,match_number",
        })
        .select("*");

      if (upsertError) {
        setResultsError(upsertError.message);
        return;
      }

      // Backward compatibility: keep public.teams placement/kills synced for Match 1
      if (matchNumber === 1) {
        const legacyResponses = await Promise.all(
          updates.map((u) =>
            supabase
              .from("teams")
              .update({ placement: u.placement, kills: u.kills })
              .eq("id", u.team_id)
          )
        );
        const legacyFailed = legacyResponses.find((res) => res.error);
        if (legacyFailed?.error) {
          setResultsError(legacyFailed.error.message);
          return;
        }

        const updateMap = new Map(updates.map((u) => [u.team_id, u]));
        setTeams((prev) =>
          prev.map((team) => {
            const updated = updateMap.get(team.id);
            return updated
              ? { ...team, placement: updated.placement, kills: updated.kills }
              : team;
          })
        );
      }

      const savedRows = (upsertedRows ?? []) as MatchScore[];
      setMatchScores((prev) => {
        const remaining = prev.filter((r) => r.match_number !== matchNumber);
        return [...remaining, ...savedRows];
      });
      setScoreOverridesByMatch((prev) => {
        const next = { ...prev };
        delete next[matchNumber];
        return next;
      });

      const hasScores = updates.some(
        (u) => u.placement !== null || u.kills > 0
      );
      const tournamentPatch: {
        status?: "completed";
        match_labels?: Record<string, string>;
      } = {};

      if (hasScores && tournament.status !== "completed") {
        tournamentPatch.status = "completed";
      }

      const cleanedLabels = mergeAndCleanMatchLabels(
        tournament.match_labels,
        matchLabelOverrides
      );
      const currentPersistedLabels = mergeAndCleanMatchLabels(
        tournament.match_labels,
        {}
      );
      const labelsChanged =
        JSON.stringify(cleanedLabels) !==
        JSON.stringify(currentPersistedLabels);
      if (labelsChanged) {
        tournamentPatch.match_labels = cleanedLabels;
      }

      if (Object.keys(tournamentPatch).length > 0) {
        const { error: patchError } = await supabase
          .from("tournaments")
          .update(tournamentPatch)
          .eq("id", tournament.id);

        if (patchError) {
          setResultsError(patchError.message);
          return;
        }

        setTournament((prev) =>
          prev
            ? {
                ...prev,
                ...(tournamentPatch.status
                  ? { status: tournamentPatch.status }
                  : {}),
                ...(tournamentPatch.match_labels
                  ? { match_labels: tournamentPatch.match_labels }
                  : {}),
              }
            : prev
        );
        if (labelsChanged) {
          setMatchLabelOverrides({});
        }
      }

      setResultsSavedBanner(
        `Saved Match ${matchNumber} results for ${updates.length} approved team${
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

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    if (!tournament) return;
    if (!subscription.loading && !subscription.hasProFeatures) {
      e.target.value = "";
      setUpgradeDefaultPlan("pro");
      setUpgradeReason(
        "Custom tournament logos are included in Scrims Pro (₹399/mo). Upgrade via UPI to add your branding to exports."
      );
      setUpgradeModalOpen(true);
      return;
    }
    const file = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (!file) return;

    setLogoError(null);
    if (!file.type.startsWith("image/")) {
      setLogoError("Please select a valid image file (PNG, JPG, WEBP, SVG).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoError("Logo image must be 5 MB or smaller.");
      return;
    }

    setUploadingLogo(true);
    try {
      const fileExt = file.name.split(".").pop()?.toLowerCase() || "png";
      const filePath = `${tournament.organizer_id}/${tournament.id}-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("tournament-logos")
        .upload(filePath, file, {
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) {
        setLogoError(`Failed to upload logo: ${uploadError.message}`);
        return;
      }

      const { data: urlData } = supabase.storage
        .from("tournament-logos")
        .getPublicUrl(filePath);

      const publicLogoUrl = urlData.publicUrl;
      const { error: updateError } = await supabase
        .from("tournaments")
        .update({ custom_logo_url: publicLogoUrl })
        .eq("id", tournament.id);

      if (updateError) {
        setLogoError(updateError.message);
        return;
      }

      setTournament((prev) =>
        prev ? { ...prev, custom_logo_url: publicLogoUrl } : prev
      );
    } catch (err) {
      setLogoError(
        err instanceof Error ? err.message : "Failed to upload custom logo."
      );
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleResetCustomLogo() {
    if (!tournament) return;
    setLogoError(null);
    setUploadingLogo(true);
    try {
      const { error: updateError } = await supabase
        .from("tournaments")
        .update({ custom_logo_url: null })
        .eq("id", tournament.id);

      if (updateError) {
        setLogoError(updateError.message);
        return;
      }

      setTournament((prev) =>
        prev ? { ...prev, custom_logo_url: null } : prev
      );
    } catch (err) {
      setLogoError(
        err instanceof Error ? err.message : "Failed to reset custom logo."
      );
    } finally {
      setUploadingLogo(false);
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
      const fileSuffix =
        selectedMatchView === "overall"
          ? "overall-points-table"
          : totalMatches > 1
            ? `match-${selectedMatchView}-points-table`
            : "points-table";
      const link = document.createElement("a");
      link.download = `${slug}-${fileSuffix}.png`;
      link.href = dataUrl;
      link.click();

      const hasScores =
        selectedMatchView === "overall"
          ? overallStandings.some(
              (row) => row.matchesPlayed > 0 || row.totalKills > 0
            )
          : standings.some(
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
              <PlanStatusBadge
                effectivePlan={subscription.effectivePlan}
                freeSecondsRemaining={subscription.freeSecondsRemaining}
                dailyFreeStartedAt={subscription.dailyFreeStartedAt}
                loading={subscription.loading}
                onUpgradeClick={() => {
                  setUpgradeDefaultPlan("pro");
                  setUpgradeReason(null);
                  setUpgradeModalOpen(true);
                }}
              />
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
          {/* Multi-Match Selector & Overall Standings Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-3">
            <div className="flex flex-wrap items-center gap-2">
              {Array.from({ length: totalMatches }, (_, idx) => idx + 1).map(
                (matchNum) => {
                  const isSelected = selectedMatchView === matchNum;
                  return (
                    <button
                      key={`match-pill-${matchNum}`}
                      type="button"
                      onClick={() => {
                        setSelectedMatchView(matchNum);
                        setResultsSavedBanner(null);
                      }}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition-all ${
                        isSelected
                          ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.2)]"
                          : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                      }`}
                    >
                      {formatMatchPillLabel(matchNum, effectiveMatchLabels)}
                    </button>
                  );
                }
              )}

              <button
                type="button"
                onClick={handleAddMatch}
                disabled={addingMatch}
                className="inline-flex items-center gap-1 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/40 px-3 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:border-emerald-500/50 hover:text-emerald-300 disabled:opacity-50"
              >
                {addingMatch ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>Add Match</span>
                {!subscription.hasProFeatures && (
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                    Pro
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedMatchView("overall");
                setResultsSavedBanner(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all ${
                selectedMatchView === "overall"
                  ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.22)]"
                  : "border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-cyan-500/40 hover:text-cyan-300"
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>Overall Standings</span>
            </button>
          </div>

          {/* Match Score Input OR Overall Standings Summary */}
          {selectedMatchView === "overall" ? (
            <section className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 sm:p-6">
              <div className="flex flex-col gap-2 border-b border-zinc-800/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    Overall Standings ({totalMatches}{" "}
                    {totalMatches === 1 ? "Match" : "Matches"})
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Aggregated across Match 1 through Match {totalMatches}. Select
                    any Match pill above to edit scores.
                  </p>
                </div>
                <span className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 font-mono text-xs font-semibold text-cyan-300">
                  {overallStandings.length} Approved Teams
                </span>
              </div>

              {overallStandings.length === 0 ? (
                <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 px-6 py-12 text-center">
                  <Trophy className="h-8 w-8 text-zinc-600" />
                  <p className="mt-3 text-sm font-semibold text-zinc-300">
                    No approved teams yet
                  </p>
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/40">
                  <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-zinc-800 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        <th className="py-3 pl-4">#</th>
                        <th className="py-3">Team Name</th>
                        <th className="py-3 text-right">Matches</th>
                        <th className="py-3 text-right">Kills</th>
                        <th className="py-3 text-right">Place Pts</th>
                        <th className="py-3 pr-4 text-right text-emerald-400">
                          Overall Pts
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70">
                      {overallStandings.map((row, idx) => (
                        <tr key={row.team.id} className="hover:bg-zinc-900/60">
                          <td className="py-2.5 pl-4 font-mono font-bold text-zinc-300">
                            #{idx + 1}
                          </td>
                          <td className="py-2.5 font-semibold text-white">
                            {row.team.team_name}
                          </td>
                          <td className="py-2.5 text-right font-mono text-zinc-400">
                            {row.matchesPlayed}
                          </td>
                          <td className="py-2.5 text-right font-mono font-bold text-cyan-300">
                            {row.totalKills}
                          </td>
                          <td className="py-2.5 text-right font-mono text-zinc-300">
                            {row.totalPlacePts}
                          </td>
                          <td className="py-2.5 pr-4 text-right font-mono text-sm font-black text-emerald-400">
                            {row.overallPts}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : (
            <section className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 sm:p-6">
              <div className="flex flex-col gap-3 border-b border-zinc-800/80 pb-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-white">
                      {formatMatchPillLabel(
                        activeMatchNumber,
                        effectiveMatchLabels
                      )}{" "}
                      Score Input &amp; Live Standings
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Enter Rank (1–25) and Kills for Match {activeMatchNumber}.
                      Standings auto-sort live.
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
                        <span>Saving Match {activeMatchNumber}…</span>
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        <span>Save Match Results</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Optional Map Label & Quick-Fill Chips */}
                <div className="flex flex-col gap-2 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-1 items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                    <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Map Name
                    </span>
                    <input
                      type="text"
                      maxLength={32}
                      value={getMatchMapInput(activeMatchNumber)}
                      onChange={(e) =>
                        handleMatchMapInputChange(
                          activeMatchNumber,
                          e.target.value
                        )
                      }
                      onBlur={() => {
                        void persistMatchLabels();
                      }}
                      placeholder="Optional (e.g. Erangel)"
                      aria-label={`Map name for Match ${activeMatchNumber}`}
                      className="w-full max-w-[200px] rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>

                  {mapPresets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {mapPresets.map((preset) => {
                        const isSelected =
                          getMatchMapInput(activeMatchNumber).trim() === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              void handleSelectMapPreset(
                                activeMatchNumber,
                                preset
                              );
                            }}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                              isSelected
                                ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-300"
                                : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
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
                    const input = getScoreInput(row.team, activeMatchNumber);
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
                              aria-label={`Rank for ${row.team.team_name} in Match ${activeMatchNumber}`}
                              value={input.placement}
                              onChange={(e) =>
                                handleScoreChange(
                                  row.team,
                                  activeMatchNumber,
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
                              aria-label={`Kills for ${row.team.team_name} in Match ${activeMatchNumber}`}
                              value={input.kills}
                              onChange={(e) =>
                                handleScoreChange(
                                  row.team,
                                  activeMatchNumber,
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
          )}

          {/* Custom Branding Card */}
          <section className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                  <ImagePlus className="h-5 w-5" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-white">
                      Custom Clan / Tournament Logo
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                      <Sparkles className="h-3 w-3" />
                      {tournament.is_pro ? "Pro Active" : "Trial Preview"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Replaces the default Scrims badge at the top-left of your
                    exported PNG points table.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!subscription.loading && !subscription.hasProFeatures ? (
                  <button
                    type="button"
                    onClick={() => {
                      setUpgradeDefaultPlan("pro");
                      setUpgradeReason(
                        "Custom tournament logos are included in Scrims Pro (₹399/mo). Upgrade via UPI to replace the Scrims badge with your org logo."
                      );
                      setUpgradeModalOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-200 transition-colors hover:border-amber-400/60 hover:bg-amber-500/15"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Custom Logo (Pro)</span>
                  </button>
                ) : (
                  <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300">
                    {uploadingLogo ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Uploading…</span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {tournament.custom_logo_url
                            ? "Change Logo"
                            : "Upload Custom Logo"}
                        </span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingLogo}
                      onChange={handleLogoUpload}
                      className="sr-only"
                    />
                  </label>
                )}

                {tournament.custom_logo_url && (
                  <button
                    type="button"
                    onClick={handleResetCustomLogo}
                    disabled={uploadingLogo}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs font-semibold text-zinc-400 transition-colors hover:text-rose-300 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {logoError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{logoError}</span>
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
                disabled={exportingPng || approvedTeams.length === 0}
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
                      {tournament.custom_logo_url ? (
                        <div className="inline-flex items-center">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={tournament.custom_logo_url}
                            alt={tournament.title}
                            crossOrigin="anonymous"
                            className="h-12 w-auto max-w-[200px] rounded-xl border border-zinc-700/80 bg-zinc-950/70 object-contain p-1"
                          />
                        </div>
                      ) : (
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
                      )}

                      <h3 className="mt-3 text-3xl font-black uppercase tracking-tight text-white">
                        {tournament.title}
                      </h3>
                      <p className="mt-1 text-sm font-semibold tracking-wide text-cyan-300">
                        {tournament.game} • {tournament.mode} •{" "}
                        {(() => {
                          if (selectedMatchView === "overall") {
                            const lineup = formatOverallMapLineup(
                              totalMatches,
                              effectiveMatchLabels
                            );
                            return lineup
                              ? `Overall Standings (${lineup})`
                              : `Overall Standings (${totalMatches} ${
                                  totalMatches === 1 ? "Match" : "Matches"
                                })`;
                          }

                          const mapLabel = getMatchLabel(
                            effectiveMatchLabels,
                            selectedMatchView
                          );
                          if (mapLabel) {
                            return `Match ${selectedMatchView} (${mapLabel}) Points Table`;
                          }
                          return totalMatches > 1
                            ? `Match ${selectedMatchView} Points Table`
                            : "Official Points Table";
                        })()}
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
                  {selectedMatchView === "overall" ? (
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-zinc-800 text-[11px] font-bold uppercase tracking-[0.15em] text-zinc-400">
                          <th className="w-16 py-3 pl-4">#</th>
                          <th className="py-3">Team Name</th>
                          <th className="w-24 py-3 text-right">Matches</th>
                          <th className="w-24 py-3 text-right">Kills</th>
                          <th className="w-28 py-3 text-right">Place Pts</th>
                          <th className="w-36 py-3 pr-4 text-right text-emerald-400">
                            Overall Pts
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/70">
                        {overallStandings.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="py-10 text-center text-sm text-zinc-500"
                            >
                              Approve teams to generate overall standings.
                            </td>
                          </tr>
                        ) : (
                          overallStandings.map((row, index) => {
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
                                  <span className="text-base font-extrabold tracking-tight text-white">
                                    {row.team.team_name}
                                  </span>
                                </td>
                                <td className="py-3.5 text-right font-mono text-base font-bold text-zinc-400">
                                  {row.matchesPlayed}
                                </td>
                                <td className="py-3.5 text-right font-mono text-base font-bold text-cyan-300">
                                  {row.totalKills}
                                </td>
                                <td className="py-3.5 text-right font-mono text-base font-bold text-zinc-300">
                                  {row.totalPlacePts}
                                </td>
                                <td className="py-3.5 pr-4 text-right font-mono text-lg font-black text-emerald-400">
                                  {row.overallPts}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  ) : (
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
                  )}
                </div>

                {/* Conditional Free-Tier Footer */}
                {!(tournament.is_pro || subscription.hasProFeatures) && (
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
          {hasAnySavedResults && payoutWinners.length > 0 && (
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
                {payoutWinners.map((row, index) => {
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
                      <div className="flex min-w-0 items-center gap-3">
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

      <UpgradeModal
        open={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
        userId={tournament.organizer_id}
        userEmail={organizerEmail}
        defaultPlan={upgradeDefaultPlan}
        reasonMessage={upgradeReason}
        onSubmitted={() => {
          void subscription.reload();
        }}
      />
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
