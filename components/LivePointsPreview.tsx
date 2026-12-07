"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Loader2, Plus, Trophy } from "lucide-react";
import { type ModeOption, supabase, type Tournament } from "@/lib/supabase";

interface PreviewTeam {
  id: string;
  tournament_id: string;
  team_name: string;
  placement: number | null;
  kills: number;
  created_at: string;
}

const PREVIEW_MODES: ModeOption[] = ["Squad", "Duo", "Solo"];

export function LivePointsPreview() {
  const [selectedMode, setSelectedMode] = useState<ModeOption>("Squad");
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [teamsByTournament, setTeamsByTournament] = useState<
    Record<string, PreviewTeam[]>
  >({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadPreviewData() {
      try {
        const { data: tournamentRows, error: tournamentError } = await supabase
          .from("tournaments")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(30);

        if (!active) return;

        if (tournamentError || !tournamentRows || tournamentRows.length === 0) {
          setTournaments([]);
          setTeamsByTournament({});
          setLoading(false);
          return;
        }

        const fetchedTournaments = tournamentRows as Tournament[];
        const tournamentIds = fetchedTournaments.map((t) => t.id);

        const { data: teamRows } = await supabase
          .from("teams")
          .select("id, tournament_id, team_name, placement, kills, created_at")
          .in("tournament_id", tournamentIds)
          .eq("status", "approved")
          .order("created_at", { ascending: true });

        if (!active) return;

        const grouped: Record<string, PreviewTeam[]> = {};
        for (const team of (teamRows ?? []) as PreviewTeam[]) {
          if (!grouped[team.tournament_id]) {
            grouped[team.tournament_id] = [];
          }
          grouped[team.tournament_id].push(team);
        }

        setTournaments(fetchedTournaments);
        setTeamsByTournament(grouped);
      } catch {
        if (active) {
          setTournaments([]);
          setTeamsByTournament({});
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadPreviewData();

    return () => {
      active = false;
    };
  }, []);

  const activeTournament = useMemo(() => {
    const matchingMode = tournaments.filter(
      (t) => t.mode.toLowerCase() === selectedMode.toLowerCase()
    );
    if (matchingMode.length === 0) return null;

    const withScores = matchingMode.find((t) => {
      const approved = teamsByTournament[t.id] ?? [];
      return approved.some(
        (team) => team.placement !== null || (team.kills ?? 0) > 0
      );
    });

    return withScores ?? matchingMode[0];
  }, [selectedMode, teamsByTournament, tournaments]);

  const topStandings = useMemo(() => {
    if (!activeTournament) return [];
    const approved = teamsByTournament[activeTournament.id] ?? [];

    const rows = approved.map((team) => {
      const kills = Math.max(0, team.kills ?? 0);
      const placePts =
        team.placement !== null
          ? Number(
              activeTournament.placement_points?.[String(team.placement)] ?? 0
            )
          : 0;
      const totalPts = placePts + kills * activeTournament.kill_point;

      return {
        id: team.id,
        teamName: team.team_name,
        wwcd: team.placement === 1,
        placePts,
        kills,
        totalPts,
      };
    });

    rows.sort((a, b) => {
      if (b.totalPts !== a.totalPts) return b.totalPts - a.totalPts;
      if (b.placePts !== a.placePts) return b.placePts - a.placePts;
      if (b.kills !== a.kills) return b.kills - a.kills;
      return a.teamName.localeCompare(b.teamName);
    });

    return rows.slice(0, 4);
  }, [activeTournament, teamsByTournament]);

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-4 shadow-[0_0_50px_rgba(6,182,212,0.1)] sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800/80 pb-3.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            <span className="text-[11px] font-semibold uppercase tracking-widest text-emerald-400">
              Live Points Table Preview
            </span>
          </div>

          {loading ? (
            <div className="mt-1.5 h-5 w-40 animate-pulse rounded bg-zinc-800/80" />
          ) : activeTournament ? (
            <Link
              href={`/t/${activeTournament.id}`}
              className="group mt-1 inline-flex max-w-full items-center gap-1 text-base font-bold text-white transition-colors hover:text-emerald-300"
            >
              <span className="truncate">{activeTournament.title}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-emerald-300" />
            </Link>
          ) : (
            <h2 className="mt-1 text-base font-bold text-zinc-300">
              No {selectedMode} Scrims Yet
            </h2>
          )}
        </div>

        {/* Mode Selector Tabs */}
        <div
          role="tablist"
          aria-label="Filter preview by mode"
          className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900/80 p-0.5"
        >
          {PREVIEW_MODES.map((mode) => {
            const isSelected = selectedMode === mode;
            return (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedMode(mode)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                  isSelected
                    ? "bg-cyan-500/20 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.18)]"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {mode}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-[196px] flex-col items-center justify-center gap-2 py-8">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
          <span className="text-xs text-zinc-500">
            Loading live {selectedMode} standings…
          </span>
        </div>
      ) : !activeTournament ? (
        <div className="flex min-h-[196px] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800/90 bg-zinc-900/30 px-4 py-8 text-center mt-3.5">
          <Trophy className="h-6 w-6 text-zinc-600" />
          <p className="mt-2.5 text-sm font-semibold text-zinc-300">
            No {selectedMode} scrims launched yet
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Be the first organizer to host a {selectedMode} lobby on scrims.site.
          </p>
          <Link
            href="/create"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 transition-all hover:bg-emerald-400"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Create a {selectedMode} Scrim</span>
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-3.5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800/80 text-[11px] uppercase tracking-wider text-zinc-500">
                  <th className="py-2 pr-2 font-medium">#</th>
                  <th className="py-2 pr-2 font-medium">Team</th>
                  <th className="px-2 py-2 text-right font-medium">Place</th>
                  <th className="px-2 py-2 text-right font-medium">Kills</th>
                  <th className="py-2 pl-2 text-right font-semibold text-emerald-400">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900 font-mono">
                {topStandings.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center font-sans text-xs text-zinc-400"
                    >
                      Approved teams and match scores will appear here live.{" "}
                      <Link
                        href={`/t/${activeTournament.id}`}
                        className="font-semibold text-emerald-400 hover:underline"
                      >
                        Open tournament →
                      </Link>
                    </td>
                  </tr>
                ) : (
                  topStandings.map((row, index) => {
                    const rank = index + 1;
                    return (
                      <tr
                        key={row.id}
                        className={
                          rank === 1
                            ? "bg-emerald-500/[0.07]"
                            : "hover:bg-zinc-900/60"
                        }
                      >
                        <td className="py-2.5 pr-2 font-bold text-zinc-300">
                          {rank === 1 ? (
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-emerald-500/20 text-emerald-300">
                              1
                            </span>
                          ) : (
                            `0${rank}`
                          )}
                        </td>
                        <td className="py-2.5 pr-2 font-sans text-xs font-semibold text-zinc-100">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate max-w-[140px] sm:max-w-[180px]">
                              {row.teamName}
                            </span>
                            {row.wwcd && (
                              <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-right tabular-nums text-zinc-400">
                          {row.placePts}
                        </td>
                        <td className="px-2 py-2.5 text-right tabular-nums text-cyan-300">
                          {row.kills}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-bold tabular-nums text-emerald-400">
                          {row.totalPts}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-zinc-900/60 px-3 py-2.5 text-xs text-zinc-400">
            <span>
              {activeTournament.kill_point === 1
                ? "1 Kill = 1 Pt"
                : `1 Kill = ${activeTournament.kill_point} Pts`}{" "}
              • Ranks 1–10
            </span>
            <Link
              href={`/t/${activeTournament.id}`}
              className="font-semibold text-cyan-300 transition-colors hover:text-cyan-200"
            >
              FF • BGMI &amp; more →
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
