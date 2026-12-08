const BASE = "https://parser.mercura.ai/v1";

export const WRAPPED_SCHEMA = {
  type: "object",
  properties: {
    top_artists: {
      type: "array",
      items: { type: "string" },
      description:
        "Ranked list under the heading 'Top Artists', in order 1 to 5. Artist names only, without the rank number. Keep the original script (e.g. Cyrillic).",
    },
    top_songs: {
      type: "array",
      items: { type: "string" },
      description:
        "Ranked list under the heading 'Top Songs', in order 1 to 5. Song titles only, without the rank number. Keep the original script (e.g. Cyrillic).",
    },
    minutes_listened: {
      type: "integer",
      description: "The number under 'Minutes Listened', as an integer without thousands separators.",
    },
    top_genre: {
      type: "string",
      description: "The text under 'Top Genre'.",
    },
  },
  required: ["top_artists", "top_songs", "minutes_listened", "top_genre"],
};

export type WrappedData = {
  top_artists: string[];
  top_songs: string[];
  minutes_listened: number | null;
  top_genre: string | null;
};

export class MercuraError extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(message);
  }
}

function key() {
  const k = process.env.MERCURA_API_KEY;
  if (!k) throw new Error("MERCURA_API_KEY missing");
  return k;
}

async function asError(res: Response) {
  let code = "http_" + res.status;
  let msg = res.statusText;
  try {
    const j = await res.json();
    code = j?.error?.code ?? code;
    msg = j?.error?.message ?? msg;
  } catch {}
  return new MercuraError(code, msg, res.status);
}

export async function submitParse(file: Blob, filename: string): Promise<string> {
  const form = new FormData();
  form.append("file", file, filename);
  form.append("schema", JSON.stringify(WRAPPED_SCHEMA));
  const res = await fetch(`${BASE}/parse`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key()}` },
    body: form,
  });
  if (!res.ok) throw await asError(res);
  const j = await res.json();
  return j.id as string;
}

export type JobState =
  | { status: "queued" | "running"; retryAfter: number }
  | { status: "succeeded"; data: WrappedData; flags: Record<string, unknown> }
  | { status: "failed" | "cancelled" | "deleted"; error: string };

export async function getJob(id: string): Promise<JobState> {
  const res = await fetch(`${BASE}/parse/${id}`, {
    headers: { Authorization: `Bearer ${key()}` },
    cache: "no-store",
  });
  if (!res.ok) throw await asError(res);
  const j = await res.json();
  if (j.status === "queued" || j.status === "running") {
    return { status: j.status, retryAfter: Number(res.headers.get("retry-after") ?? 2) };
  }
  if (j.status === "succeeded") {
    const v = j.result?.data?.value ?? {};
    return {
      status: "succeeded",
      data: {
        top_artists: (v.top_artists ?? []).slice(0, 5),
        top_songs: (v.top_songs ?? []).slice(0, 5),
        minutes_listened: typeof v.minutes_listened === "number" ? v.minutes_listened : null,
        top_genre: v.top_genre ?? null,
      },
      flags: j.result?.flags ?? {},
    };
  }
  return { status: j.status, error: j.error?.message ?? j.status };
}
