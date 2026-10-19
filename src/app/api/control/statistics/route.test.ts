import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ authorized: vi.fn(), dataset: vi.fn() }));
vi.mock("@/lib/control/auth", () => ({ hasControlPanelSession: mocks.authorized }));
vi.mock("@/lib/control/statistics", () => ({ getPlayerStatisticsDataset: mocks.dataset }));
vi.mock("@/lib/osu/modes", () => import("../../../../lib/osu/modes"));
import { GET } from "./route";
beforeEach(() => { vi.resetAllMocks(); mocks.authorized.mockResolvedValue(true); mocks.dataset.mockResolvedValue({ mode: "mania", players: [] }); });
it("authenticates before querying statistics", async () => {
  mocks.authorized.mockResolvedValue(false);
  expect((await GET(new Request("http://localhost/api/control/statistics"))).status).toBe(401);
  expect(mocks.dataset).not.toHaveBeenCalled();
});
it("only requests a validated mode", async () => {
  expect((await GET(new Request("http://localhost/api/control/statistics?mode=mania"))).status).toBe(200);
  expect(mocks.dataset).toHaveBeenCalledWith("mania");
  mocks.dataset.mockClear();
  expect((await GET(new Request("http://localhost/api/control/statistics?mode=invalid"))).status).toBe(400);
  expect(mocks.dataset).not.toHaveBeenCalled();
});
it("defaults old links to osu without querying all modes", async () => {
  await GET(new Request("http://localhost/api/control/statistics"));
  expect(mocks.dataset).toHaveBeenCalledWith("osu");
});
