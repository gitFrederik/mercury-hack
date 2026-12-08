import { db } from "@/lib/db";
import { SEEDS } from "@/lib/seed-data";

/** POST { action: "seed" | "clear-seed" | "reset" | "retry-failed" } with header x-admin-secret */
export async function POST(req: Request) {
  const secret = process.env.ADMIN_SECRET;
  if (!secret || req.headers.get("x-admin-secret") !== secret)
    return Response.json({ error: "Forbidden" }, { status: 403 });
  const { action } = await req.json().catch(() => ({}));
  const sb = db();

  if (action === "seed") {
    const rows = SEEDS.map((s) => ({ ...s, status: "done", is_seed: true }));
    const { error } = await sb.from("profiles").insert(rows);
    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ ok: true, inserted: rows.length });
  }
  if (action === "clear-seed") {
    const { error } = await sb.from("profiles").delete().eq("is_seed", true);
    return Response.json({ ok: !error, error: error?.message });
  }
  if (action === "retry-failed") {
    const { error } = await sb
      .from("profiles")
      .update({ status: "queued", error: null, mercura_job_id: null })
      .eq("status", "failed")
      .not("image_path", "is", null);
    return Response.json({ ok: !error, error: error?.message });
  }
  if (action === "reset") {
    const { data: files } = await sb.storage.from("uploads").list("", { limit: 1000 });
    if (files?.length) await sb.storage.from("uploads").remove(files.map((f) => f.name));
    const { error } = await sb.from("profiles").delete().not("id", "is", null);
    return Response.json({ ok: !error, error: error?.message });
  }
  return Response.json({ error: "Unknown action" }, { status: 400 });
}
