import { after } from "next/server";
import { db } from "@/lib/db";
import { pump } from "@/lib/pump";

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function POST(req: Request) {
  const form = await req.formData();
  const nickname = String(form.get("nickname") ?? "").trim().slice(0, 24);
  const file = form.get("file");
  if (!nickname) return Response.json({ error: "Pick a nickname" }, { status: 400 });
  if (!(file instanceof File)) return Response.json({ error: "Missing image" }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return Response.json({ error: "Upload a PNG, JPG or WebP screenshot" }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "Image too large (max 4 MB)" }, { status: 400 });

  const sb = db();
  const id = crypto.randomUUID();
  const path = `${id}.${ext}`;
  const { error: upErr } = await sb.storage.from("uploads").upload(path, file, { contentType: file.type });
  if (upErr) return Response.json({ error: upErr.message }, { status: 500 });

  const { data, error } = await sb
    .from("profiles")
    .insert({ id, nickname, image_path: path })
    .select("id,edit_token")
    .single();
  if (error) return Response.json({ error: error.message }, { status: 500 });

  after(() => pump(true));
  return Response.json({ id: data.id, token: data.edit_token });
}
