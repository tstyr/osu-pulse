import { getPlayerStatisticsDataset } from "@/lib/control/statistics";
import { hasControlPanelSession } from "@/lib/control/auth";
import { isOsuMode } from "@/lib/osu/modes";

export async function GET(request: Request) {
  if (!(await hasControlPanelSession())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const mode = new URL(request.url).searchParams.get("mode") ?? "osu";
  if (!isOsuMode(mode)) return Response.json({ error: "Invalid mode" }, { status: 400 });
  return Response.json(await getPlayerStatisticsDataset(mode), {
    headers: { "Cache-Control": "private, max-age=15, stale-while-revalidate=15" },
  });
}
