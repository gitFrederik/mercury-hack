import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { submitParse, getJob } from "../lib/mercura.ts";

const path = process.argv[2];
const buf = readFileSync(path);
const type = path.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
const t0 = Date.now();
const id = await submitParse(new Blob([buf], { type }), basename(path));
console.log("job", id);
for (;;) {
  const s = await getJob(id);
  if (s.status === "queued" || s.status === "running") {
    await new Promise((r) => setTimeout(r, Math.max(1, s.retryAfter) * 1000));
    continue;
  }
  console.log(((Date.now() - t0) / 1000).toFixed(1) + "s", JSON.stringify(s, null, 2));
  break;
}
