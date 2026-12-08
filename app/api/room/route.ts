import { after } from "next/server";
import { allProfiles } from "@/lib/db";
import { pump } from "@/lib/pump";
import { computeRoom } from "@/lib/room";

export async function GET() {
  after(() => pump());
  const profiles = await allProfiles();
  const { stats, edges } = computeRoom(profiles);
  return Response.json({
    profiles: profiles.filter((p) => p.status !== "failed"),
    queue: {
      queued: profiles.filter((p) => p.status === "queued").length,
      parsing: profiles.filter((p) => p.status === "parsing").length,
    },
    stats,
    edges,
  });
}
