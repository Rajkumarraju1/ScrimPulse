import { createClient } from "@supabase/supabase-js";
import { cache } from "react";

export interface SeoTournamentSummary {
  id: string;
  title: string;
  game: string;
  mode: string;
  entry_fee: number;
  prize_pool: string | null;
  status: "open" | "completed";
  custom_logo_url: string | null;
  created_at: string;
}

export interface SitemapTournamentEntry {
  id: string;
  status: "open" | "completed";
  created_at: string;
}

function getServerSupabaseClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export const getTournamentForSeo = cache(
  async (id: string): Promise<SeoTournamentSummary | null> => {
    const client = getServerSupabaseClient();
    if (!client || !id) return null;

    try {
      const { data, error } = await client
        .from("tournaments")
        .select(
          "id, title, game, mode, entry_fee, prize_pool, status, custom_logo_url, created_at"
        )
        .eq("id", id)
        .maybeSingle();

      if (error || !data) return null;
      return data as SeoTournamentSummary;
    } catch {
      return null;
    }
  }
);

export async function getRecentTournamentsForSitemap(): Promise<
  SitemapTournamentEntry[]
> {
  const client = getServerSupabaseClient();
  if (!client) return [];

  try {
    const { data, error } = await client
      .from("tournaments")
      .select("id, status, created_at")
      .order("created_at", { ascending: false })
      .limit(500);

    if (error || !data) return [];
    return data as SitemapTournamentEntry[];
  } catch {
    return [];
  }
}

export function serializeJsonLd(payload: unknown): string {
  return JSON.stringify(payload).replace(/</g, "\\u003c");
}
