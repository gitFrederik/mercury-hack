import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Profile } from "./types";

let client: SupabaseClient | null = null;

export function db() {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
    const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !secret) throw new Error("Supabase env vars missing");
    client = createClient(url, secret, { auth: { persistSession: false } });
  }
  return client;
}

export const PUBLIC_COLS = "id,nickname,status,artists,songs,minutes,genre,error,is_seed,created_at";

export async function allProfiles(): Promise<Profile[]> {
  const { data, error } = await db()
    .from("profiles")
    .select(PUBLIC_COLS)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data as Profile[];
}
