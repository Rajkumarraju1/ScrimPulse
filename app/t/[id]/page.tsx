"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Gamepad2,
  ImagePlus,
  IndianRupee,
  Loader2,
  MessageCircle,
  Plus,
  Send,
  Share2,
  Skull,
  Smartphone,
  Table2,
  Trash2,
  Trophy,
  Upload,
  Users,
  Wallet,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import {
  computeOverallStandings,
  computeSingleMatchStandings,
  formatMatchPillLabel,
  formatOverallMapLineup,
  getMatchLabel,
} from "@/lib/scoring";
import {
  type MatchScore,
  type PlayerEntry,
  supabase,
  type Tournament,
} from "@/lib/supabase";

type PublicTab = "register" | "teams" | "results";
type PublicMatchView = "overall" | number;

interface PublicTeam {
  id: string;
  tournament_id: string;
  team_name: string;
  players: { ign?: string }[];
  status: "pending" | "approved" | "rejected";
  placement: number | null;
  kills: number;
  created_at: string;
}

const RANKS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"] as const;

function getModeRosterLimits(mode: string): {
  min: number;
  max: number;
  initial: number;
} {
  const normalized = mode.trim().toLowerCase();
  if (normalized === "solo") return { min: 1, max: 1, initial: 1 };
  if (normalized === "duo") return { min: 2, max: 2, initial: 2 };
  return { min: 1, max: 4, initial: 4 };
}

function createEmptyPlayers(count: number): PlayerEntry[] {
  return Array.from({ length: count }, () => ({ ign: "", uid: "" }));
}

function RegistrationLoadingFallback() {
  return (
    <div className="mx-auto mt-8 flex min-h-[300px] max-w-3xl flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-8">
      <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
      <p className="text-sm text-zinc-400">Loading tournament details…</p>
    </div>
  );
}

interface PlayerFieldError {
  ign?: string;
  uid?: string;
}

interface RegistrationFieldErrors {
  teamName?: string;
  captainWhatsapp?: string;
  players: Record<number, PlayerFieldError>;
  screenshot?: string;
}

const EMPTY_FIELD_ERRORS: RegistrationFieldErrors = {
  players: {},
};

const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
const IN_GAME_UID_REGEX = /^\d{8,11}$/;

function PublicRegistrationContent() {
  const params = useParams<{ id: string }>();
  const tournamentId = params?.id;

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<PublicTeam[]>([]);
  const [matchScores, setMatchScores] = useState<MatchScore[]>([]);
  const [activeTab, setActiveTab] = useState<PublicTab>("register");
  const [publicMatchView, setPublicMatchView] =
    useState<PublicMatchView>("overall");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Registration form state
  const [teamName, setTeamName] = useState("");
  const [captainWhatsapp, setCaptainWhatsapp] = useState("");
  const [players, setPlayers] = useState<PlayerEntry[]>(createEmptyPlayers(4));
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] =
    useState<RegistrationFieldErrors>(EMPTY_FIELD_ERRORS);
  const [submittedTeamName, setSubmittedTeamName] = useState<string | null>(
    null
  );
  const [copiedUpi, setCopiedUpi] = useState(false);

  const teamNameInputRef = useRef<HTMLInputElement | null>(null);
  const captainWhatsappInputRef = useRef<HTMLInputElement | null>(null);
  const playerIgnRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const playerUidRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const screenshotBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!tournamentId) return;
    let active = true;

    async function loadTournament() {
      const [{ data, error }, { data: teamsData }, { data: matchScoresData }] =
        await Promise.all([
          supabase.from("tournaments").select("*").eq("id", tournamentId).single(),
          supabase
            .from("teams")
            .select(
              "id, tournament_id, team_name, players, status, placement, kills, created_at"
            )
            .eq("tournament_id", tournamentId)
            .order("created_at", { ascending: true }),
          supabase
            .from("match_scores")
            .select("id, tournament_id, team_id, match_number, placement, kills")
            .eq("tournament_id", tournamentId)
            .order("match_number", { ascending: true }),
        ]);

      if (!active) return;

      if (error || !data) {
        setLoadError(
          error?.message ?? "This tournament could not be found."
        );
      } else {
        const fetched = data as Tournament;
        const fetchedTeams = (teamsData ?? []) as PublicTeam[];
        const fetchedMatchScores = (matchScoresData ?? []) as MatchScore[];
        const hasLegacyResults = fetchedTeams.some(
          (t) =>
            t.status === "approved" &&
            (t.placement !== null || (t.kills ?? 0) > 0)
        );
        const hasMultiMatchResults = fetchedMatchScores.some(
          (m) => m.placement !== null || (m.kills ?? 0) > 0
        );
        const isTournamentCompleted =
          fetched.status === "completed" ||
          hasLegacyResults ||
          hasMultiMatchResults;

        const maxScoreMatch = fetchedMatchScores.reduce(
          (max, row) => Math.max(max, row.match_number),
          1
        );
        const computedTotalMatches = Math.max(
          1,
          fetched.total_matches ?? 1,
          maxScoreMatch
        );

        setTournament(fetched);
        setTeams(fetchedTeams);
        setMatchScores(fetchedMatchScores);
        setPublicMatchView(computedTotalMatches > 1 ? "overall" : 1);
        setActiveTab(isTournamentCompleted ? "results" : "register");
        const limits = getModeRosterLimits(fetched.mode);
        setPlayers(createEmptyPlayers(limits.initial));
      }
      setLoading(false);
    }

    loadTournament();
    return () => {
      active = false;
    };
  }, [tournamentId]);

  useEffect(() => {
    return () => {
      if (screenshotPreview) {
        URL.revokeObjectURL(screenshotPreview);
      }
    };
  }, [screenshotPreview]);

  const approvedTeams = useMemo(
    () => teams.filter((team) => team.status === "approved"),
    [teams]
  );

  const pendingTeams = useMemo(
    () => teams.filter((team) => team.status === "pending"),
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

  const hasMultiMatch = useMemo(() => {
    const distinctMatches = new Set(matchScores.map((r) => r.match_number)).size;
    return totalMatches > 1 || distinctMatches > 1;
  }, [matchScores, totalMatches]);

  const hasSavedResults = useMemo(
    () =>
      matchScores.some(
        (row) => row.placement !== null || (row.kills ?? 0) > 0
      ) ||
      approvedTeams.some(
        (team) => team.placement !== null || (team.kills ?? 0) > 0
      ),
    [approvedTeams, matchScores]
  );

  const isCompleted = useMemo(
    () => tournament?.status === "completed" || hasSavedResults,
    [hasSavedResults, tournament?.status]
  );

  const activeMatchNumber =
    typeof publicMatchView === "number" ? publicMatchView : 1;

  const standings = useMemo(() => {
    if (!tournament) return [];
    return computeSingleMatchStandings(
      approvedTeams,
      tournament.placement_points,
      tournament.kill_point,
      activeMatchNumber,
      matchScores
    );
  }, [activeMatchNumber, approvedTeams, matchScores, tournament]);

  const overallStandings = useMemo(() => {
    if (!tournament) return [];
    return computeOverallStandings(
      approvedTeams,
      tournament.placement_points,
      tournament.kill_point,
      totalMatches,
      matchScores
    );
  }, [approvedTeams, matchScores, totalMatches, tournament]);

  const rosterLimits = useMemo(
    () =>
      tournament
        ? getModeRosterLimits(tournament.mode)
        : { min: 1, max: 4, initial: 4 },
    [tournament]
  );

  function handleCaptainWhatsappChange(value: string) {
    const digitsOnly = value.replace(/\D/g, "").slice(0, 10);
    setCaptainWhatsapp(digitsOnly);
    setFieldErrors((prev) =>
      prev.captainWhatsapp ? { ...prev, captainWhatsapp: undefined } : prev
    );
  }

  function handlePlayerChange(
    index: number,
    field: keyof PlayerEntry,
    value: string
  ) {
    const nextValue =
      field === "uid" ? value.replace(/\D/g, "").slice(0, 11) : value;

    setPlayers((prev) =>
      prev.map((player, i) =>
        i === index ? { ...player, [field]: nextValue } : player
      )
    );

    setFieldErrors((prev) => {
      if (field === "ign") {
        if (!prev.players[index]?.ign) return prev;
        const nextPlayers = { ...prev.players };
        const nextEntry = { ...nextPlayers[index] };
        delete nextEntry.ign;
        if (!nextEntry.uid) delete nextPlayers[index];
        else nextPlayers[index] = nextEntry;
        return { ...prev, players: nextPlayers };
      }

      // When any UID changes, clear UID errors across roster (clears stale duplicate errors too)
      const hasAnyUidError = Object.values(prev.players).some((err) => err.uid);
      if (!hasAnyUidError) return prev;
      const nextPlayers: Record<number, PlayerFieldError> = {};
      for (const [key, entry] of Object.entries(prev.players)) {
        if (entry.ign) {
          nextPlayers[Number(key)] = { ign: entry.ign };
        }
      }
      return { ...prev, players: nextPlayers };
    });
  }

  function handleAddPlayer() {
    setPlayers((prev) => {
      if (prev.length >= rosterLimits.max) return prev;
      return [...prev, { ign: "", uid: "" }];
    });
  }

  function handleRemovePlayer(index: number) {
    setPlayers((prev) => {
      if (prev.length <= rosterLimits.min) return prev;
      return prev.filter((_, i) => i !== index);
    });
    setFieldErrors((prev) => {
      const nextPlayers: Record<number, PlayerFieldError> = {};
      for (const [key, entry] of Object.entries(prev.players)) {
        const idx = Number(key);
        if (idx < index) nextPlayers[idx] = entry;
        else if (idx > index) nextPlayers[idx - 1] = entry;
      }
      return { ...prev, players: nextPlayers };
    });
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setSubmitError(null);
    const file = e.target.files?.[0] ?? null;

    if (screenshotPreview) {
      URL.revokeObjectURL(screenshotPreview);
      setScreenshotPreview(null);
    }

    if (!file) {
      setScreenshotFile(null);
      return;
    }

    if (!file.type.startsWith("image/")) {
      setSubmitError("Please upload a valid image file (PNG, JPG, or WEBP).");
      setScreenshotFile(null);
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setSubmitError("Screenshot must be 5 MB or smaller.");
      setScreenshotFile(null);
      return;
    }

    setScreenshotFile(file);
    setScreenshotPreview(URL.createObjectURL(file));
    setFieldErrors((prev) =>
      prev.screenshot ? { ...prev, screenshot: undefined } : prev
    );
  }

  function focusInvalidTarget(target: HTMLElement | null) {
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    ) {
      target.focus({ preventScroll: true });
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!tournament) return;

    setSubmitError(null);

    const trimmedTeamName = teamName.trim();
    const trimmedWhatsapp = captainWhatsapp.replace(/\D/g, "");
    const nextErrors: RegistrationFieldErrors = { players: {} };
    let firstInvalidTarget: HTMLElement | null = null;
    let firstErrorSummary: string | null = null;

    const recordInvalid = (message: string, target: HTMLElement | null) => {
      if (!firstErrorSummary) firstErrorSummary = message;
      if (!firstInvalidTarget && target) firstInvalidTarget = target;
    };

    if (!trimmedTeamName) {
      nextErrors.teamName = "Please enter your team name.";
      recordInvalid(nextErrors.teamName, teamNameInputRef.current);
    }

    if (!INDIAN_MOBILE_REGEX.test(trimmedWhatsapp)) {
      nextErrors.captainWhatsapp = "Enter a valid 10-digit mobile number";
      recordInvalid(
        nextErrors.captainWhatsapp,
        captainWhatsappInputRef.current
      );
    }

    const seenUids = new Set<string>();
    const sanitizedPlayers: PlayerEntry[] = [];

    players.forEach((player, idx) => {
      const ign = player.ign.trim();
      const uid = player.uid.replace(/\D/g, "");
      const isRequiredSlot = idx < rosterLimits.min;
      const isEntered = ign.length > 0 || uid.length > 0;
      const rowErrors: PlayerFieldError = {};

      if ((isRequiredSlot || isEntered) && !ign) {
        rowErrors.ign = `Player ${idx + 1} IGN is required`;
        recordInvalid(rowErrors.ign, playerIgnRefs.current[idx] ?? null);
      }

      if ((isRequiredSlot || isEntered) && !uid) {
        rowErrors.uid = `Player ${idx + 1} UID is required`;
        recordInvalid(rowErrors.uid, playerUidRefs.current[idx] ?? null);
      } else if (uid.length > 0 && !IN_GAME_UID_REGEX.test(uid)) {
        rowErrors.uid = "UID must be 8–11 digits";
        recordInvalid(rowErrors.uid, playerUidRefs.current[idx] ?? null);
      } else if (uid.length > 0) {
        if (seenUids.has(uid)) {
          rowErrors.uid = "Duplicate UID in roster";
          recordInvalid(rowErrors.uid, playerUidRefs.current[idx] ?? null);
        } else {
          seenUids.add(uid);
        }
      }

      if (rowErrors.ign || rowErrors.uid) {
        nextErrors.players[idx] = rowErrors;
      }

      if (ign && uid) {
        sanitizedPlayers.push({ ign, uid });
      }
    });

    const requiresScreenshot = tournament.entry_fee > 0;
    if (requiresScreenshot && !screenshotFile) {
      nextErrors.screenshot = `Payment screenshot is required for ₹${tournament.entry_fee} entry.`;
      recordInvalid(nextErrors.screenshot, screenshotBoxRef.current);
    }

    const hasPlayerErrors = Object.keys(nextErrors.players).length > 0;
    if (
      nextErrors.teamName ||
      nextErrors.captainWhatsapp ||
      hasPlayerErrors ||
      nextErrors.screenshot
    ) {
      setFieldErrors(nextErrors);
      setSubmitError(
        firstErrorSummary ??
          "Please fix the highlighted registration fields before submitting."
      );
      focusInvalidTarget(firstInvalidTarget);
      return;
    }

    setFieldErrors(EMPTY_FIELD_ERRORS);

    setSubmitting(true);
    try {
      let publicScreenshotUrl: string | null = null;

      if (screenshotFile) {
        const fileExt =
          screenshotFile.name.split(".").pop()?.toLowerCase() || "png";
        const uniqueId =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const filePath = `${tournament.id}/${Date.now()}-${uniqueId}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from("screenshots")
          .upload(filePath, screenshotFile, {
            cacheControl: "3600",
            upsert: false,
          });

        if (uploadError) {
          setSubmitError(
            `Failed to upload payment screenshot: ${uploadError.message}`
          );
          return;
        }

        const { data: urlData } = supabase.storage
          .from("screenshots")
          .getPublicUrl(filePath);

        publicScreenshotUrl = urlData.publicUrl;
      }

      const { error: insertError } = await supabase.from("teams").insert({
        tournament_id: tournament.id,
        team_name: trimmedTeamName,
        captain_whatsapp: trimmedWhatsapp,
        players: sanitizedPlayers,
        payment_screenshot_url: publicScreenshotUrl,
        status: "pending",
      });

      if (insertError) {
        setSubmitError(insertError.message);
        return;
      }

      setTeams((prev) => [
        ...prev,
        {
          id: `local-${Date.now()}`,
          tournament_id: tournament.id,
          team_name: trimmedTeamName,
          players: sanitizedPlayers.map(({ ign }) => ({ ign })),
          status: "pending",
          placement: null,
          kills: 0,
          created_at: new Date().toISOString(),
        },
      ]);
      setSubmittedTeamName(trimmedTeamName);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Something went wrong while submitting registration."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetAnotherTeam() {
    setSubmittedTeamName(null);
    setTeamName("");
    setCaptainWhatsapp("");
    setPlayers(createEmptyPlayers(rosterLimits.initial));
    setScreenshotFile(null);
    if (screenshotPreview) {
      URL.revokeObjectURL(screenshotPreview);
      setScreenshotPreview(null);
    }
    setSubmitError(null);
    setFieldErrors(EMPTY_FIELD_ERRORS);
  }

  async function handleCopyUpiId() {
    if (!tournament?.upi_id) return;
    try {
      await navigator.clipboard.writeText(tournament.upi_id);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setSubmitError("Could not copy UPI ID to clipboard.");
    }
  }

  const whatsappShareUrl = useMemo(() => {
    if (!tournament) return "https://wa.me/";
    const shareText = `🔥 *SCRIMS - ${tournament.title} Registration is Open!*\n🎮 ${tournament.game} • ${tournament.mode}\n💰 Entry: ${
      tournament.entry_fee === 0 ? "Free" : `₹${tournament.entry_fee}`
    }${tournament.prize_pool ? ` | 🏆 Prize: ${tournament.prize_pool}` : ""}\n\nRegister your squad on scrims.site:\nhttps://scrims.site/t/${tournament.id}`;
    return `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  }, [tournament]);

  const whatsappResultsShareUrl = useMemo(() => {
    if (!tournament) return "https://wa.me/";
    const isOverall = hasMultiMatch && publicMatchView === "overall";
    const topLines = (
      isOverall
        ? overallStandings.slice(0, 5).map(
            (row, idx) =>
              `#${idx + 1} ${row.team.team_name} — ${row.overallPts} pts (${row.totalKills} kills)`
          )
        : standings.slice(0, 5).map(
            (row, idx) =>
              `#${idx + 1} ${row.team.team_name} — ${row.totalPts} pts (${row.kills} kills)`
          )
    ).join("\n");
    const summaryBlock = topLines
      ? `\n\n${topLines}`
      : "\n\nLive standings updated on scrims.site!";
    const label = isOverall
      ? (() => {
          const lineup = formatOverallMapLineup(
            totalMatches,
            tournament.match_labels
          );
          return lineup ? `Overall Standings (${lineup})` : "Overall Standings";
        })()
      : (() => {
          const matchNum =
            typeof publicMatchView === "number" ? publicMatchView : 1;
          const mapLabel = getMatchLabel(tournament.match_labels, matchNum);
          if (mapLabel) {
            return `Match ${matchNum} (${mapLabel}) Points Table`;
          }
          return hasMultiMatch
            ? `Match ${matchNum} Points Table`
            : "Points Table";
        })();
    const shareText = `🏆 *SCRIMS - ${tournament.title} ${label}* (${tournament.game} • ${tournament.mode})${summaryBlock}\n\nView full standings:\nhttps://scrims.site/t/${tournament.id}`;
    return `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  }, [
    hasMultiMatch,
    overallStandings,
    publicMatchView,
    standings,
    totalMatches,
    tournament,
  ]);

  if (loading) {
    return <RegistrationLoadingFallback />;
  }

  if (loadError || !tournament) {
    return (
      <div className="mx-auto mt-8 max-w-2xl rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-300">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <h1 className="text-base font-bold text-white">
              Tournament Unavailable
            </h1>
            <p className="mt-1 text-rose-200/80">
              {loadError ?? "Tournament not found."}
            </p>
            <Link
              href="/"
              className="mt-4 inline-flex items-center rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:text-white"
            >
              Back to Scrims
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      {/* Tournament Overview Card */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 shadow-[0_0_45px_rgba(16,185,129,0.08)] sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {isCompleted ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs font-semibold text-zinc-300">
              <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400" />
              Match Completed • Registration Closed
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Open for Registration
            </span>
          )}
          <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-xs font-semibold text-cyan-300">
            {tournament.game} • {tournament.mode}
          </span>
        </div>

        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          {tournament.title}
        </h1>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500">
              <Gamepad2 className="h-3.5 w-3.5 text-cyan-400" />
              <span>Format</span>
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
            <p className="mt-1 font-mono text-sm font-bold text-emerald-300">
              {tournament.entry_fee === 0 ? "Free" : `₹${tournament.entry_fee}`}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              <span>Prize Pool</span>
            </div>
            <p className="mt-1 text-sm font-bold text-white">
              {tournament.prize_pool || "Glory / Scrim"}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500">
              <Skull className="h-3.5 w-3.5 text-cyan-400" />
              <span>Kill Points</span>
            </div>
            <p className="mt-1 font-mono text-sm font-bold text-cyan-300">
              {tournament.kill_point} pt / kill
            </p>
          </div>
        </div>

        {/* Placement Points Rules */}
        <div className="mt-5 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
              Placement Points Rules (Ranks 1–10)
            </h2>
            <span className="text-[11px] text-zinc-500">
              + {tournament.kill_point} pt per finish
            </span>
          </div>
          <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-10">
            {RANKS.map((rank) => (
              <div
                key={rank}
                className="flex flex-col items-center rounded-lg border border-zinc-800 bg-zinc-950/90 py-1.5"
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
        </div>
      </section>

      {/* Mobile-Friendly Public Tabs */}
      <div
        role="tablist"
        aria-label="Tournament views"
        className={`grid grid-cols-1 gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-1.5 ${
          isCompleted ? "sm:grid-cols-2" : "sm:grid-cols-3"
        }`}
      >
        {!isCompleted && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "register"}
            onClick={() => setActiveTab("register")}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-all sm:text-sm ${
              activeTab === "register"
                ? "bg-emerald-500 text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.28)]"
                : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            <span>
              {tournament.mode.trim().toLowerCase() === "solo"
                ? "Register Solo"
                : tournament.mode.trim().toLowerCase() === "duo"
                  ? "Register Duo"
                  : "Register Squad"}
            </span>
          </button>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "teams"}
          onClick={() => setActiveTab("teams")}
          className={`inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-all sm:text-sm ${
            activeTab === "teams"
              ? "bg-cyan-400 text-zinc-950 shadow-[0_0_20px_rgba(34,211,238,0.28)]"
              : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Confirmed Teams ({approvedTeams.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={
            activeTab === "results" ||
            (isCompleted && activeTab === "register")
          }
          onClick={() => setActiveTab("results")}
          className={`inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-all sm:text-sm ${
            activeTab === "results" ||
            (isCompleted && activeTab === "register")
              ? "bg-amber-400 text-zinc-950 shadow-[0_0_20px_rgba(251,191,36,0.28)]"
              : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
          }`}
        >
          <Table2 className="h-3.5 w-3.5" />
          <span>Points Table &amp; Results</span>
        </button>
      </div>

      {!isCompleted && activeTab === "register" && (
        <>
          {/* Confirmation Card or Registration Form */}
          {submittedTeamName ? (
        <section className="rounded-2xl border border-emerald-500/40 bg-emerald-500/[0.07] p-6 text-center shadow-[0_0_40px_rgba(16,185,129,0.12)] sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
            <CheckCircle2 className="h-7 w-7" />
          </div>

          <h2 className="mt-4 text-2xl font-extrabold text-white">
            Registration Submitted!
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-300">
            <span className="font-bold text-emerald-300">
              {submittedTeamName}
            </span>{" "}
            has been registered for{" "}
            <span className="font-semibold text-white">{tournament.title}</span>
            . Status is currently{" "}
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-xs font-semibold text-amber-300">
              pending
            </span>{" "}
            until the organizer approves your slot.
          </p>

          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-zinc-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] transition-all hover:bg-emerald-400 sm:w-auto"
            >
              <Share2 className="h-4 w-4" />
              <span>Share Tournament on WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={handleResetAnotherTeam}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-5 py-3 text-sm font-semibold text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white sm:w-auto"
            >
              Register Another Team
            </button>
          </div>
        </section>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 sm:p-7"
        >
          <div className="border-b border-zinc-800/80 pb-4">
            <h2 className="text-xl font-bold text-white">Team Registration</h2>
            <p className="mt-1 text-xs text-zinc-400 sm:text-sm">
              No account needed. Enter your squad details below to request a
              slot.
            </p>
          </div>

          {submitError && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="mt-5 space-y-5">
            {/* Team Name & Captain WhatsApp */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="team-name"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400"
                >
                  <Users className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Team Name</span>
                </label>
                <input
                  ref={teamNameInputRef}
                  id="team-name"
                  type="text"
                  required
                  aria-invalid={Boolean(fieldErrors.teamName)}
                  value={teamName}
                  onChange={(e) => {
                    setTeamName(e.target.value);
                    if (fieldErrors.teamName) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        teamName: undefined,
                      }));
                    }
                  }}
                  placeholder="e.g. Team Phoenix"
                  className={`w-full rounded-xl border bg-zinc-900/90 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none ${
                    fieldErrors.teamName
                      ? "border-red-500 focus:border-red-500"
                      : "border-zinc-800 focus:border-emerald-500"
                  }`}
                />
                {fieldErrors.teamName && (
                  <p
                    role="alert"
                    className="mt-1.5 text-xs font-medium text-red-400"
                  >
                    {fieldErrors.teamName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="captain-whatsapp"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Captain WhatsApp Number</span>
                </label>
                <input
                  ref={captainWhatsappInputRef}
                  id="captain-whatsapp"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  aria-invalid={Boolean(fieldErrors.captainWhatsapp)}
                  value={captainWhatsapp}
                  onChange={(e) => handleCaptainWhatsappChange(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className={`w-full rounded-xl border bg-zinc-900/90 px-3.5 py-2.5 font-mono text-sm text-white placeholder-zinc-500 focus:outline-none ${
                    fieldErrors.captainWhatsapp
                      ? "border-red-500 focus:border-red-500"
                      : "border-zinc-800 focus:border-cyan-500"
                  }`}
                />
                {fieldErrors.captainWhatsapp && (
                  <p
                    role="alert"
                    className="mt-1.5 text-xs font-medium text-red-400"
                  >
                    {fieldErrors.captainWhatsapp}
                  </p>
                )}
              </div>
            </div>

            {/* Dynamic Player Roster */}
            <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Player Roster ({tournament.mode})
                  </h3>
                  <p className="text-xs text-zinc-400">
                    {rosterLimits.max === 1
                      ? "Enter the solo player's IGN and In-Game UID."
                      : rosterLimits.max === 2
                        ? "Enter both Duo players' IGNs and In-Game UIDs."
                        : "Enter up to 4 Squad players (IGN + In-Game UID)."}
                  </p>
                </div>

                {players.length < rosterLimits.max && (
                  <button
                    type="button"
                    onClick={handleAddPlayer}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Player</span>
                  </button>
                )}
              </div>

              <div className="mt-4 space-y-3">
                {players.map((player, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                        Player {idx + 1}
                        {idx === 0 ? " (Captain)" : ""}
                      </span>
                      {players.length > rosterLimits.min && (
                        <button
                          type="button"
                          onClick={() => handleRemovePlayer(idx)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 transition-colors hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div>
                        <input
                          ref={(el) => {
                            playerIgnRefs.current[idx] = el;
                          }}
                          type="text"
                          required={idx < rosterLimits.min}
                          aria-invalid={Boolean(fieldErrors.players[idx]?.ign)}
                          value={player.ign}
                          onChange={(e) =>
                            handlePlayerChange(idx, "ign", e.target.value)
                          }
                          placeholder={`Player ${idx + 1} IGN`}
                          aria-label={`Player ${idx + 1} IGN`}
                          className={`w-full rounded-lg border bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none ${
                            fieldErrors.players[idx]?.ign
                              ? "border-red-500 focus:border-red-500"
                              : "border-zinc-800 focus:border-emerald-500"
                          }`}
                        />
                        {fieldErrors.players[idx]?.ign && (
                          <p
                            role="alert"
                            className="mt-1 text-xs font-medium text-red-400"
                          >
                            {fieldErrors.players[idx]?.ign}
                          </p>
                        )}
                      </div>

                      <div>
                        <input
                          ref={(el) => {
                            playerUidRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          maxLength={11}
                          required={idx < rosterLimits.min}
                          aria-invalid={Boolean(fieldErrors.players[idx]?.uid)}
                          value={player.uid}
                          onChange={(e) =>
                            handlePlayerChange(idx, "uid", e.target.value)
                          }
                          placeholder={`Player ${idx + 1} UID`}
                          aria-label={`Player ${idx + 1} UID`}
                          className={`w-full rounded-lg border bg-zinc-900 px-3 py-2 font-mono text-sm text-white placeholder-zinc-500 focus:outline-none ${
                            fieldErrors.players[idx]?.uid
                              ? "border-red-500 focus:border-red-500"
                              : "border-zinc-800 focus:border-cyan-500"
                          }`}
                        />
                        {fieldErrors.players[idx]?.uid && (
                          <p
                            role="alert"
                            className="mt-1 text-xs font-medium text-red-400"
                          >
                            {fieldErrors.players[idx]?.uid}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Step 1: Pay Entry Fee (when entry_fee > 0) */}
            {tournament.entry_fee > 0 && (
              <div className="rounded-2xl border border-emerald-500/45 bg-gradient-to-br from-emerald-500/[0.1] via-zinc-900/90 to-cyan-500/[0.08] p-4 shadow-[0_0_30px_rgba(16,185,129,0.08)] sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wallet className="h-4.5 w-4.5 text-emerald-400" />
                    <h3 className="text-sm font-extrabold text-white sm:text-base">
                      Step 1: Pay Entry Fee (₹{tournament.entry_fee})
                    </h3>
                  </div>
                  <span className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                    UPI Payment
                  </span>
                </div>

                {tournament.qr_code_url && (
                  <div className="mt-4 flex flex-col items-center">
                    <div className="rounded-2xl border border-zinc-700 bg-white p-3 shadow-lg">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={tournament.qr_code_url}
                        alt="Organizer UPI payment QR code"
                        className="h-52 w-52 object-contain sm:h-56 sm:w-56"
                      />
                    </div>
                    <p className="mt-2 text-[11px] font-medium text-zinc-400">
                      Scan with GPay, PhonePe, Paytm, or any UPI app
                    </p>
                  </div>
                )}

                {tournament.upi_id ? (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-col gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/90 p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                          Organizer UPI ID
                        </p>
                        <p className="mt-0.5 truncate font-mono text-sm font-bold text-cyan-300">
                          {tournament.upi_id}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleCopyUpiId}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-bold text-cyan-300 transition-colors hover:bg-cyan-500/20"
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
                      href={`upi://pay?pa=${encodeURIComponent(
                        tournament.upi_id
                      )}&pn=${encodeURIComponent(tournament.title)}&am=${
                        tournament.entry_fee
                      }&cu=INR`}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-3 text-sm font-extrabold text-zinc-950 shadow-[0_0_20px_rgba(34,211,238,0.28)] transition-all hover:bg-cyan-300 active:scale-[0.99]"
                    >
                      <Smartphone className="h-4 w-4" />
                      <span>Pay ₹{tournament.entry_fee} via UPI App</span>
                    </a>
                  </div>
                ) : !tournament.qr_code_url ? (
                  <p className="mt-3 text-xs text-zinc-300">
                    No UPI ID or QR code was attached to this tournament.
                    Please confirm payment details with the organizer before
                    uploading your screenshot below.
                  </p>
                ) : null}
              </div>
            )}

            {/* Step 2: Payment Screenshot Upload */}
            <div
              ref={screenshotBoxRef}
              className={`rounded-2xl border bg-zinc-900/40 p-4 ${
                fieldErrors.screenshot
                  ? "border-red-500"
                  : "border-zinc-800/90"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ImagePlus className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-sm font-bold text-white">
                    {tournament.entry_fee > 0
                      ? "Step 2: Upload Payment Screenshot"
                      : "Payment Screenshot"}
                  </h3>
                </div>
                {tournament.entry_fee > 0 ? (
                  <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                    Required • ₹{tournament.entry_fee}
                  </span>
                ) : (
                  <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    Optional (Free Lobby)
                  </span>
                )}
              </div>

              <label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-700 bg-zinc-950/70 px-4 py-5 text-center transition-colors hover:border-emerald-500/60">
                <Upload className="h-6 w-6 text-zinc-400" />
                <span className="mt-2 text-sm font-semibold text-zinc-200">
                  {screenshotFile
                    ? screenshotFile.name
                    : "Tap to upload UPI / payment screenshot"}
                </span>
                <span className="mt-1 text-xs text-zinc-500">
                  PNG, JPG, or WEBP up to 5 MB
                </span>
                <input
                  type="file"
                  accept="image/*"
                  required={tournament.entry_fee > 0}
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              {fieldErrors.screenshot && (
                <p
                  role="alert"
                  className="mt-2 text-xs font-medium text-red-400"
                >
                  {fieldErrors.screenshot}
                </p>
              )}

              {screenshotPreview && (
                <div className="mt-3 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={screenshotPreview}
                    alt="Selected payment screenshot preview"
                    className="mx-auto max-h-56 rounded-lg object-contain"
                  />
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-zinc-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] transition-all hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Submitting Registration…</span>
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                <span>Submit Team Registration</span>
              </>
            )}
          </button>
        </form>
      )}
        </>
      )}

      {activeTab === "teams" && (
        <section className="space-y-6 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
            <div>
              <h2 className="text-xl font-bold text-white">
                Confirmed Teams ({approvedTeams.length})
              </h2>
              <p className="mt-1 text-xs text-zinc-400 sm:text-sm">
                Verified lobby slots and registered player IGNs.
              </p>
            </div>
            <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs font-semibold text-emerald-300">
              {approvedTeams.length} Confirmed
            </span>
          </div>

          {approvedTeams.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 px-6 py-12 text-center">
              <Users className="h-8 w-8 text-zinc-600" />
              <p className="mt-3 text-sm font-semibold text-zinc-300">
                No confirmed teams yet
              </p>
              <p className="mt-1 max-w-sm text-xs text-zinc-500">
                Teams appear here as soon as the organizer approves their
                registration.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {approvedTeams.map((team, idx) => (
                <article
                  key={team.id}
                  className="rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                        Slot #{idx + 1}
                      </span>
                      <h3 className="mt-0.5 truncate text-base font-bold text-white">
                        {team.team_name}
                      </h3>
                    </div>
                    <span className="shrink-0 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      Approved
                    </span>
                  </div>

                  {Array.isArray(team.players) && team.players.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {team.players.map((player, pIdx) => (
                        <span
                          key={`${team.id}-ign-${pIdx}`}
                          className="rounded-lg border border-zinc-800 bg-zinc-950/90 px-2.5 py-1 text-xs font-medium text-zinc-200"
                        >
                          {player.ign || `Player ${pIdx + 1}`}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}

          {pendingTeams.length > 0 && (
            <div className="border-t border-zinc-800/80 pt-5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
                <Clock className="h-3.5 w-3.5 text-amber-400" />
                <span>Awaiting Organizer Approval ({pendingTeams.length})</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {pendingTeams.map((team) => (
                  <div
                    key={team.id}
                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/40 px-3 py-1.5 text-xs"
                  >
                    <span className="font-semibold text-zinc-300">
                      {team.team_name}
                    </span>
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                      Pending
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {(activeTab === "results" ||
        (isCompleted && activeTab === "register")) && (
        <section className="space-y-5 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 sm:p-7">
          <div className="flex flex-col gap-3 border-b border-zinc-800/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-white">
                Points Table &amp; Standings
              </h2>
              <p className="mt-1 text-xs text-zinc-400 sm:text-sm">
                {(() => {
                  const singleLabel = getMatchLabel(
                    tournament.match_labels,
                    activeMatchNumber
                  );
                  const lineup = formatOverallMapLineup(
                    totalMatches,
                    tournament.match_labels
                  );
                  if (hasMultiMatch && publicMatchView === "overall" && lineup) {
                    return `Overall Standings (${lineup}) • ${tournament.kill_point} pt/kill scoring.`;
                  }
                  if (singleLabel) {
                    return `Match ${activeMatchNumber} (${singleLabel}) • ${tournament.kill_point} pt/kill scoring.`;
                  }
                  return `Official match rankings calculated from placement and ${tournament.kill_point} pt/kill scoring.`;
                })()}
              </p>
            </div>

            <a
              href={whatsappResultsShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.28)] transition-all hover:bg-emerald-400 sm:text-sm"
            >
              <Share2 className="h-4 w-4" />
              <span>Share Results on WhatsApp</span>
            </a>
          </div>

          {hasMultiMatch && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPublicMatchView("overall")}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all ${
                  publicMatchView === "overall"
                    ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-300"
                    : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                }`}
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>Overall Standings</span>
              </button>

              {Array.from({ length: totalMatches }, (_, idx) => idx + 1).map(
                (matchNum) => (
                  <button
                    key={`public-match-${matchNum}`}
                    type="button"
                    onClick={() => setPublicMatchView(matchNum)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition-all ${
                      publicMatchView === matchNum
                        ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                        : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    }`}
                  >
                    {formatMatchPillLabel(matchNum, tournament.match_labels)}
                  </button>
                )
              )}
            </div>
          )}

          {!hasSavedResults && approvedTeams.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              Match scores have not been published yet. Confirmed teams are
              listed below and will rank automatically once results are saved.
            </div>
          )}

          {approvedTeams.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 px-6 py-12 text-center">
              <Trophy className="h-8 w-8 text-zinc-600" />
              <p className="mt-3 text-sm font-semibold text-zinc-300">
                No standings available yet
              </p>
              <p className="mt-1 max-w-sm text-xs text-zinc-500">
                Standings appear here once squads are confirmed and match scores
                are posted.
              </p>
            </div>
          ) : hasMultiMatch && publicMatchView === "overall" ? (
            <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-[#09090b]">
              <table className="w-full min-w-[520px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-zinc-800 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    <th className="w-16 py-3 pl-4">#</th>
                    <th className="py-3">Team Name</th>
                    <th className="w-20 py-3 text-right">Matches</th>
                    <th className="w-20 py-3 text-right">Kills</th>
                    <th className="w-24 py-3 text-right">Place Pts</th>
                    <th className="w-28 py-3 pr-4 text-right text-emerald-400">
                      Overall Pts
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {overallStandings.map((row, index) => {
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
                        <td className="py-3 pl-4">
                          <span
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg font-mono text-xs font-black ${rankBadgeClass}`}
                          >
                            {rank}
                          </span>
                        </td>
                        <td className="py-3">
                          <span className="text-sm font-bold text-white sm:text-base">
                            {row.team.team_name}
                          </span>
                        </td>
                        <td className="py-3 text-right font-mono text-sm font-bold text-zinc-400 sm:text-base">
                          {row.matchesPlayed}
                        </td>
                        <td className="py-3 text-right font-mono text-sm font-bold text-cyan-300 sm:text-base">
                          {row.totalKills}
                        </td>
                        <td className="py-3 text-right font-mono text-sm font-bold text-zinc-300 sm:text-base">
                          {row.totalPlacePts}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-base font-black text-emerald-400 sm:text-lg">
                          {row.overallPts}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-[#09090b]">
              <table className="w-full min-w-[460px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-zinc-800 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    <th className="w-16 py-3 pl-4">#</th>
                    <th className="py-3">Team Name</th>
                    <th className="w-20 py-3 text-right">Kills</th>
                    <th className="w-24 py-3 text-right">Place Pts</th>
                    <th className="w-28 py-3 pr-4 text-right text-emerald-400">
                      Total Pts
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {standings.map((row, index) => {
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
                        <td className="py-3 pl-4">
                          <span
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg font-mono text-xs font-black ${rankBadgeClass}`}
                          >
                            {rank}
                          </span>
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-white sm:text-base">
                              {row.team.team_name}
                            </span>
                            {row.placement === 1 && (
                              <span className="rounded border border-amber-400/40 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                                #1 WWCD
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 text-right font-mono text-sm font-bold text-cyan-300 sm:text-base">
                          {row.kills}
                        </td>
                        <td className="py-3 text-right font-mono text-sm font-bold text-zinc-300 sm:text-base">
                          {row.placePts}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-base font-black text-emerald-400 sm:text-lg">
                          {row.totalPts}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default function PublicTournamentRegistrationPage() {
  return (
    <div className="relative flex min-h-screen flex-col bg-[#09090b] text-zinc-100">
      <Navbar />

      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-16 -z-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.14),rgba(6,182,212,0.05)_50%,transparent_75%)]"
      />

      <main className="relative z-10 flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <Suspense fallback={<RegistrationLoadingFallback />}>
          <PublicRegistrationContent />
        </Suspense>
      </main>
    </div>
  );
}
