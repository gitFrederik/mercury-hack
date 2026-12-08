import "server-only";
import { db } from "./db";
import { getJob, MercuraError, submitParse } from "./mercura";

const MAX_ACTIVE = Number(process.env.MERCURA_MAX_ACTIVE ?? 2);
const MIN_INTERVAL_MS = 1500;
let lastRun = 0;
let running: Promise<void> | null = null;

/**
 * Advances the parse queue: checks running Mercura jobs and submits queued uploads
 * while fewer than MAX_ACTIVE are in flight. Called opportunistically by polling routes.
 */
export function pump(force = false): Promise<void> {
  if (running) return running;
  if (!force && Date.now() - lastRun < MIN_INTERVAL_MS) return Promise.resolve();
  lastRun = Date.now();
  running = doPump()
    .catch((e) => console.error("pump error", e))
    .finally(() => {
      running = null;
    });
  return running;
}

async function doPump() {
  const sb = db();

  // 1. Check jobs in flight
  const { data: parsing } = await sb
    .from("profiles")
    .select("id,mercura_job_id,updated_at")
    .eq("status", "parsing");
  for (const row of parsing ?? []) {
    if (!row.mercura_job_id) {
      // Claimed but submit never finished (crash): requeue after 60s
      if (Date.now() - new Date(row.updated_at).getTime() > 60_000)
        await sb.from("profiles").update({ status: "queued" }).eq("id", row.id);
      continue;
    }
    try {
      const s = await getJob(row.mercura_job_id);
      if (s.status === "succeeded") {
        const d = s.data;
        const empty = d.top_artists.length === 0 && d.top_songs.length === 0;
        await sb
          .from("profiles")
          .update({
            status: empty ? "failed" : "done",
            error: empty ? "Could not find Wrapped data in this image" : null,
            artists: d.top_artists,
            songs: d.top_songs,
            minutes: d.minutes_listened,
            genre: d.top_genre,
            flags: s.flags,
            updated_at: new Date().toISOString(),
          })
          .eq("id", row.id);
      } else if (s.status === "failed" || s.status === "cancelled" || s.status === "deleted") {
        await sb
          .from("profiles")
          .update({ status: "failed", error: s.error, updated_at: new Date().toISOString() })
          .eq("id", row.id);
      }
    } catch (e) {
      console.error("getJob", row.id, e);
    }
  }

  // 2. Fill free slots
  for (let i = 0; i < MAX_ACTIVE; i++) {
    const { data: claimed, error } = await sb.rpc("claim_next", { max_active: MAX_ACTIVE });
    if (error) throw error;
    const row = claimed?.[0];
    if (!row) break;
    try {
      const { data: file, error: dlErr } = await sb.storage.from("uploads").download(row.image_path);
      if (dlErr || !file) throw dlErr ?? new Error("image missing");
      const jobId = await submitParse(file, row.image_path);
      await sb
        .from("profiles")
        .update({ mercura_job_id: jobId, updated_at: new Date().toISOString() })
        .eq("id", row.id);
    } catch (e) {
      const busy = e instanceof MercuraError && (e.code === "too_many_active_jobs" || e.status === 429);
      await sb
        .from("profiles")
        .update(
          busy
            ? { status: "queued" }
            : { status: "failed", error: e instanceof Error ? e.message : String(e) },
        )
        .eq("id", row.id);
      if (busy) break;
    }
  }
}
