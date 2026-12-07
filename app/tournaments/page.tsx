"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Gamepad2,
  IndianRupee,
  Loader2,
  Plus,
  Trophy,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { supabase, type Tournament } from "@/lib/supabase";

interface DirectoryTeam {
  id: string;
  tournament_id: string;
  team_name: string;
  placement: number | null;
  kills: number;
  created_at: string;
}

type ModeFilter = "All" | "Squad" | "Duo" | "Solo";
type StatusFilter = "All" | "Open for Registration" | "Completed";

const BASE_GAME_OPTIONS = [
  "Free Fire MAX",
  "BGMI",
  "Valorant",
  "COD Mobile",
];
const MODE_FILTERS: ModeFilter[] = ["All", "Squad", "Duo", "Solo"];
const STATUS_FILTERS: StatusFilter[] = [
  "All",
  "Open for Registration",
  "Completed",
];

export default function TournamentsDirectoryPage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [teamsByTournament, setTeamsByTournament] = useState<
    Record<string, DirectoryTeam[]>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [gameFilter, setGameFilter] = useState<string>("All Games");
  const [modeFilter, setModeFilter] = useState<ModeFilter>("All");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");

  useEffect(() => {
    let active = true;

    async function loadDirectory() {
      try {
        const { data: tournamentRows, error: tournamentError } = await supabase
          .from("tournaments")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(60);

        if (!active) return;

        if (tournamentError) {
          setError(tournamentError.message);
          setLoading(false);
          return;
        }

        const fetchedTournaments = (tournamentRows ?? []) as Tournament[];
        if (fetchedTournaments.length === 0) {
          setTournaments([]);
          setTeamsByTournament({});
          setLoading(false);
          return;
        }

        const tournamentIds = fetchedTournaments.map((t) => t.id);
        const { data: teamRows, error: teamsError } = await supabase
          .from("teams")
          .select("id, tournament_id, team_name, placement, kills, created_at")
          .in("tournament_id", tournamentIds)
          .eq("status", "approved")
          .order("created_at", { ascending: true });

        if (!active) return;

        if (teamsError) {
          setError(teamsError.message);
          setLoading(false);
          return;
        }

        const grouped: Record<string, DirectoryTeam[]> = {};
        for (const team of (teamRows ?? []) as DirectoryTeam[]) {
          if (!grouped[team.tournament_id]) {
            grouped[team.tournament_id] = [];
          }
          grouped[team.tournament_id].push(team);
        }

        setTournaments(fetchedTournaments);
        setTeamsByTournament(grouped);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load tournaments directory."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadDirectory();

    return () => {
      active = false;
    };
  }, []);

  const gameOptions = useMemo(() => {
    const seen = new Set<string>(BASE_GAME_OPTIONS);
    for (const t of tournaments) {
      if (t.game?.trim()) {
        seen.add(t.game.trim());
      }
    }
    return ["All Games", ...Array.from(seen)];
  }, [tournaments]);

  const enrichedTournaments = useMemo(() => {
    return tournaments.map((tournament) => {
      const approved = teamsByTournament[tournament.id] ?? [];
      const isCompleted =
        tournament.status === "completed" ||
        approved.some(
          (team) => team.placement !== null || (team.kills ?? 0) > 0
        );
      return {
        tournament,
        approvedCount: approved.length,
        isCompleted,
      };
    });
  }, [teamsByTournament, tournaments]);

  const filteredTournaments = useMemo(() => {
    return enrichedTournaments.filter(
      ({ tournament, isCompleted }) => {
        if (
          gameFilter !== "All Games" &&
          tournament.game.trim().toLowerCase() !== gameFilter.toLowerCase()
        ) {
          return false;
        }

        if (
          modeFilter !== "All" &&
          tournament.mode.trim().toLowerCase() !== modeFilter.toLowerCase()
        ) {
          return false;
        }

        if (statusFilter === "Open for Registration" && isCompleted) {
          return false;
        }
        if (statusFilter === "Completed" && !isCompleted) {
          return false;
        }

        return true;
      }
    );
  }, [enrichedTournaments, gameFilter, modeFilter, statusFilter]);

  return (
    <div className="relative flex min-h-screen flex-col bg-[#09090b] text-zinc-100">
      <Navbar />

      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-16 -z-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.14),rgba(6,182,212,0.05)_50%,transparent_75%)]"
      />

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {/* Header */}
        <div className="flex flex-col gap-4 border-b border-zinc-800/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Gamepad2 className="h-3.5 w-3.5" />
              Public Scrims Directory
            </span>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
              Live Free Fire MAX &amp; BGMI Scrims &amp; Custom Rooms
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-zinc-400">
              Find open custom lobbies to register your squad or inspect live
              points tables from completed matches.
            </p>
          </div>

          <Link
            href="/create"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.3)] transition-all hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Host a Scrim</span>
          </Link>
        </div>

        {/* Interactive Filter Pills */}
        <section className="mt-6 space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-4 sm:p-5">
          {/* Game Filter */}
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Game
            </p>
            <div className="flex flex-wrap gap-2">
              {gameOptions.map((option) => {
                const active = gameFilter === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setGameFilter(option)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                      active
                        ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                        : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode & Status Filters */}
          <div className="grid gap-4 border-t border-zinc-800/80 pt-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Mode
              </p>
              <div className="flex flex-wrap gap-2">
                {MODE_FILTERS.map((mode) => {
                  const active = modeFilter === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setModeFilter(mode)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                        active
                          ? "border-cyan-500/60 bg-cyan-500/15 text-cyan-300"
                          : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Status
              </p>
              <div className="flex flex-wrap gap-2">
                {STATUS_FILTERS.map((status) => {
                  const active = statusFilter === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setStatusFilter(status)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                        active
                          ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                          : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                      }`}
                    >
                      {status}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Directory Content */}
        {loading ? (
          <div className="mt-8 flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-8">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
            <p className="text-sm text-zinc-400">Loading public scrims…</p>
          </div>
        ) : error ? (
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-300">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Unable to load tournaments</p>
              <p className="mt-1 text-rose-200/80">{error}</p>
            </div>
          </div>
        ) : filteredTournaments.length === 0 ? (
          <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 px-6 py-14 text-center">
            <Trophy className="h-8 w-8 text-zinc-600" />
            <p className="mt-3 text-base font-bold text-zinc-200">
              No matching tournaments found
            </p>
            <p className="mt-1 max-w-md text-xs text-zinc-500 sm:text-sm">
              Try adjusting your filters or launch a new scrim lobby for your
              squads.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {(gameFilter !== "All Games" ||
                modeFilter !== "All" ||
                statusFilter !== "All") && (
                <button
                  type="button"
                  onClick={() => {
                    setGameFilter("All Games");
                    setModeFilter("All");
                    setStatusFilter("All");
                  }}
                  className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-200 hover:text-white"
                >
                  Clear Filters
                </button>
              )}
              <Link
                href="/create"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Create Tournament</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTournaments.map(
              ({ tournament, approvedCount, isCompleted }) => (
                <article
                  key={tournament.id}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-800/90 bg-zinc-950/90 p-5 transition-colors hover:border-zinc-700"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {isCompleted ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Completed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                          Registration Open
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                        <Calendar className="h-3 w-3" />
                        {new Date(tournament.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="mt-3 flex items-start gap-3">
                      {tournament.custom_logo_url && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={tournament.custom_logo_url}
                          alt={`${tournament.title} — ${tournament.game} ${tournament.mode} tournament logo`}
                          className="h-10 w-10 shrink-0 rounded-xl border border-zinc-800 bg-zinc-900 object-contain p-1"
                        />
                      )}
                      <h2 className="line-clamp-2 text-lg font-bold tracking-tight text-white">
                        {tournament.title}
                      </h2>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <span className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-zinc-200">
                        {tournament.game}
                      </span>
                      <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-xs font-semibold text-cyan-300">
                        {tournament.mode}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3">
                      <div>
                        <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-zinc-500">
                          <IndianRupee className="h-3 w-3 text-emerald-400" />
                          Entry
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-bold text-emerald-300">
                          {tournament.entry_fee === 0
                            ? "Free"
                            : `₹${tournament.entry_fee}`}
                        </p>
                      </div>

                      <div>
                        <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-zinc-500">
                          <Trophy className="h-3 w-3 text-amber-400" />
                          Prize
                        </p>
                        <p className="mt-0.5 truncate text-xs font-bold text-white">
                          {tournament.prize_pool || "TBD"}
                        </p>
                      </div>

                      <div>
                        <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-zinc-500">
                          <Users className="h-3 w-3 text-cyan-400" />
                          Teams
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-bold text-cyan-300">
                          {approvedCount}
                        </p>
                      </div>
                    </div>
                  </div>

                  <Link
                    href={`/t/${tournament.id}`}
                    className={`mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all ${
                      isCompleted
                        ? "border border-cyan-500/40 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25"
                        : "bg-emerald-500 text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.25)] hover:bg-emerald-400"
                    }`}
                  >
                    <span>
                      {isCompleted
                        ? "View Results"
                        : tournament.mode.trim().toLowerCase() === "solo"
                          ? "Register Solo"
                          : tournament.mode.trim().toLowerCase() === "duo"
                            ? "Register Duo"
                            : "Register Squad"}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </article>
              )
            )}
          </div>
        )}
      </main>
    </div>
  );
}
