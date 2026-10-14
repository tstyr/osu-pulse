import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { join } from "node:path";

const fs = vi.hoisted(() => ({ access: vi.fn(), readdir: vi.fn() }));
vi.mock("node:fs/promises", () => fs);
import { resolveYtDlpBinary, youtubeRuntimeArgs } from "./ytdlp-runtime";

beforeEach(() => { vi.resetAllMocks(); fs.access.mockRejectedValue(new Error("missing")); fs.readdir.mockResolvedValue([]); });
afterEach(() => vi.unstubAllEnvs());

describe("YouTube runtime discovery", () => {
  it("keeps an explicit binary path and doesn't override Linux package installations", async () => {
    expect(await resolveYtDlpBinary({ YT_DLP_PATH: " /custom/yt-dlp " }, "linux")).toBe("/custom/yt-dlp");
    expect(await resolveYtDlpBinary({}, "linux")).toBe("yt-dlp");
    expect(fs.readdir).not.toHaveBeenCalled();
  });
  it("finds WinGet even when the scheduled worker PATH is stale", async () => {
    const directory = "yt-dlp.yt-dlp_Microsoft.Winget.Source_8wekyb3d8bbwe";
    fs.readdir.mockResolvedValue([{ name: directory, isDirectory: () => true }, { name: "unrelated", isDirectory: () => true }]);
    const binary = join("local", "Microsoft", "WinGet", "Packages", directory, "yt-dlp.exe");
    fs.access.mockImplementation(async (path) => { if (path !== binary) throw new Error("missing"); });
    expect(await resolveYtDlpBinary({ LOCALAPPDATA: "local" }, "win32")).toBe(binary);
    expect(fs.access).toHaveBeenCalledTimes(2);
  });
  it("retains PATH fallback when WinGet is absent", async () => {
    fs.readdir.mockRejectedValue(new Error("missing"));
    expect(await resolveYtDlpBinary({ LOCALAPPDATA: "local" }, "win32")).toBe("yt-dlp");
  });
  it("enables the existing Node runtime and the maintained default client set", () => {
    expect(youtubeRuntimeArgs({}, "node binary")).toEqual(["--js-runtimes", "node:node binary", "--extractor-args", "youtube:player_client=default"]);
  });
  it("respects an explicitly configured player client", () => {
    expect(youtubeRuntimeArgs({ YT_DLP_YOUTUBE_CLIENT: " web " })).toContain("youtube:player_client=web");
  });
});
