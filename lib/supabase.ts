import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type GameOption = "Free Fire MAX" | "BGMI" | "Valorant";
export type ModeOption = "Squad" | "Duo" | "Solo";
export type PlacementPointsMap = Record<string, number>;

export interface PlayerEntry {
  ign: string;
  uid: string;
}

export interface Tournament {
  id: string;
  organizer_id: string;
  title: string;
  game: GameOption | string;
  mode: ModeOption | string;
  entry_fee: number;
  prize_pool: string | null;
  kill_point: number;
  placement_points: PlacementPointsMap;
  is_pro: boolean;
  status: "open" | "completed";
  upi_id: string | null;
  qr_code_url: string | null;
  custom_logo_url?: string | null;
  total_matches?: number;
  match_labels?: Record<string, string>;
  created_at: string;
}

export interface MatchScore {
  id: string;
  tournament_id: string;
  team_id: string;
  match_number: number;
  placement: number | null;
  kills: number;
  created_at?: string;
}

export interface Team {
  id: string;
  tournament_id: string;
  team_name: string;
  captain_whatsapp: string;
  players: PlayerEntry[];
  payment_screenshot_url: string | null;
  status: "pending" | "approved" | "rejected";
  placement: number | null;
  kills: number;
  created_at: string;
}

export const DEFAULT_PLACEMENT_POINTS: PlacementPointsMap = {
  "1": 12,
  "2": 9,
  "3": 8,
  "4": 7,
  "5": 6,
  "6": 5,
  "7": 4,
  "8": 3,
  "9": 2,
  "10": 1,
};

let cachedClient: SupabaseClient | null = null;

function getSupabaseClient(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY environment variables."
    );
  }

  cachedClient = createClient(supabaseUrl, supabaseAnonKey);
  return cachedClient;
}

export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getSupabaseClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
