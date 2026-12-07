import type { MatchScore, PlacementPointsMap } from "./supabase";

export interface ScorableTeam {
  id: string;
  team_name: string;
  placement: number | null;
  kills: number;
}

export interface ScoreOverrideInput {
  placement: string;
  kills: string;
}

export interface SingleMatchStanding<T extends ScorableTeam> {
  team: T;
  placement: number | null;
  kills: number;
  placePts: number;
  killPts: number;
  totalPts: number;
  hasPlayed: boolean;
}

export interface OverallStanding<T extends ScorableTeam> {
  team: T;
  matchesPlayed: number;
  totalKills: number;
  totalPlacePts: number;
  totalKillPts: number;
  overallPts: number;
}

export function parsePlacementValue(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number.parseInt(trimmed, 10);
  if (Number.isNaN(parsed) || parsed < 1 || parsed > 25) return null;
  return parsed;
}

export function parseKillsValue(raw: string): number {
  const parsed = Number.parseInt(raw.trim() || "0", 10);
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, parsed);
}

export function resolveMatchScoreForTeam<T extends ScorableTeam>(
  team: T,
  matchNumber: number,
  matchScores: MatchScore[],
  overridesForMatch?: Record<string, ScoreOverrideInput>
): { placement: number | null; kills: number; hasPlayed: boolean } {
  const override = overridesForMatch?.[team.id];
  if (override) {
    const placement = parsePlacementValue(override.placement);
    const kills = parseKillsValue(override.kills);
    return {
      placement,
      kills,
      hasPlayed: placement !== null || kills > 0,
    };
  }

  const savedRow = matchScores.find(
    (row) => row.team_id === team.id && row.match_number === matchNumber
  );
  if (savedRow) {
    const kills = Math.max(0, savedRow.kills ?? 0);
    return {
      placement: savedRow.placement,
      kills,
      hasPlayed: savedRow.placement !== null || kills > 0,
    };
  }

  // Backward compatibility: if Match 1 has no match_scores entries yet, seed from teams row
  if (matchNumber === 1) {
    const hasAnyMatch1Records = matchScores.some(
      (row) => row.match_number === 1
    );
    if (!hasAnyMatch1Records) {
      const kills = Math.max(0, team.kills ?? 0);
      return {
        placement: team.placement,
        kills,
        hasPlayed: team.placement !== null || kills > 0,
      };
    }
  }

  return { placement: null, kills: 0, hasPlayed: false };
}

export function computeSingleMatchStandings<T extends ScorableTeam>(
  teams: T[],
  placementPoints: PlacementPointsMap,
  killPoint: number,
  matchNumber: number,
  matchScores: MatchScore[],
  overridesForMatch?: Record<string, ScoreOverrideInput>
): SingleMatchStanding<T>[] {
  const rows = teams.map((team) => {
    const { placement, kills, hasPlayed } = resolveMatchScoreForTeam(
      team,
      matchNumber,
      matchScores,
      overridesForMatch
    );
    const placePts =
      placement !== null ? Number(placementPoints?.[String(placement)] ?? 0) : 0;
    const killPts = kills * killPoint;
    const totalPts = placePts + killPts;

    return {
      team,
      placement,
      kills,
      placePts,
      killPts,
      totalPts,
      hasPlayed,
    };
  });

  rows.sort((a, b) => {
    if (b.totalPts !== a.totalPts) return b.totalPts - a.totalPts;
    if (b.placePts !== a.placePts) return b.placePts - a.placePts;
    if (b.kills !== a.kills) return b.kills - a.kills;
    return a.team.team_name.localeCompare(b.team.team_name);
  });

  return rows;
}

export function computeOverallStandings<T extends ScorableTeam>(
  teams: T[],
  placementPoints: PlacementPointsMap,
  killPoint: number,
  totalMatches: number,
  matchScores: MatchScore[],
  overridesByMatch?: Record<number, Record<string, ScoreOverrideInput>>
): OverallStanding<T>[] {
  const rows = teams.map((team) => {
    let matchesPlayed = 0;
    let totalKills = 0;
    let totalPlacePts = 0;

    for (let m = 1; m <= totalMatches; m += 1) {
      const { placement, kills, hasPlayed } = resolveMatchScoreForTeam(
        team,
        m,
        matchScores,
        overridesByMatch?.[m]
      );
      if (hasPlayed) {
        matchesPlayed += 1;
      }
      totalKills += kills;
      totalPlacePts +=
        placement !== null
          ? Number(placementPoints?.[String(placement)] ?? 0)
          : 0;
    }

    const totalKillPts = totalKills * killPoint;
    const overallPts = totalPlacePts + totalKillPts;

    return {
      team,
      matchesPlayed,
      totalKills,
      totalPlacePts,
      totalKillPts,
      overallPts,
    };
  });

  rows.sort((a, b) => {
    if (b.overallPts !== a.overallPts) return b.overallPts - a.overallPts;
    if (b.totalPlacePts !== a.totalPlacePts) {
      return b.totalPlacePts - a.totalPlacePts;
    }
    if (b.totalKills !== a.totalKills) return b.totalKills - a.totalKills;
    return a.team.team_name.localeCompare(b.team.team_name);
  });

  return rows;
}

const BGMI_MAP_PRESETS = ["Erangel", "Miramar", "Rondo", "Sanhok", "Vikendi"];
const FREE_FIRE_MAP_PRESETS = [
  "Bermuda",
  "Purgatory",
  "Kalahari",
  "Alpine",
  "Nexterra",
];

export function getMapPresetsForGame(game: string): string[] {
  const normalized = game.trim().toLowerCase();
  if (normalized.includes("bgmi")) return BGMI_MAP_PRESETS;
  if (normalized.includes("free fire")) return FREE_FIRE_MAP_PRESETS;
  return [];
}

export function getMatchLabel(
  matchLabels: Record<string, string> | null | undefined,
  matchNumber: number
): string {
  return matchLabels?.[String(matchNumber)]?.trim() ?? "";
}

export function formatMatchPillLabel(
  matchNumber: number,
  matchLabels: Record<string, string> | null | undefined
): string {
  const label = getMatchLabel(matchLabels, matchNumber);
  return label ? `Match ${matchNumber} • ${label}` : `Match ${matchNumber}`;
}

export function formatOverallMapLineup(
  totalMatches: number,
  matchLabels: Record<string, string> | null | undefined
): string {
  const labels: string[] = [];
  for (let m = 1; m <= totalMatches; m += 1) {
    const label = getMatchLabel(matchLabels, m);
    if (label) labels.push(label);
  }
  return labels.join(" • ");
}

export function mergeAndCleanMatchLabels(
  persisted: Record<string, string> | null | undefined,
  drafts: Record<number, string>
): Record<string, string> {
  const merged: Record<string, string> = {};
  if (persisted) {
    for (const [key, value] of Object.entries(persisted)) {
      const trimmed = value?.trim();
      if (trimmed) merged[key] = trimmed;
    }
  }
  for (const [matchKey, value] of Object.entries(drafts)) {
    const trimmed = value?.trim();
    if (trimmed) {
      merged[matchKey] = trimmed;
    } else {
      delete merged[matchKey];
    }
  }
  return merged;
}
