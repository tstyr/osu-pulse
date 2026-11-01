import { describe, expect, it, vi } from "vitest";
import { MusicLyricsSession } from "./music-lyrics-session";
import type { LyricsResult } from "./music-lyrics";
const track = { identifier: "test-id", title: "Test Song", author: "Test Artist", duration: 120_000 };
const synced: LyricsResult = { status: "synced", sourceId: 1, lines: [{ timeMs: 1000, text: "first test" }, { timeMs: 5000, text: "second test" }, { timeMs: 7000, text: "" }] };
const flush = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };

describe("guild lyrics session", () => {
  it("is opt-in, follows audio position, pause and seek/loop without its own clock", async () => {
    const lookup = vi.fn().mockResolvedValue(synced);
    const session = new MusicLyricsSession(lookup);
    expect(session.view(track, 0, false, true)).toBeNull();
    expect(lookup).not.toHaveBeenCalled();
    session.toggle();
    expect(session.view(track, 0, false, true)?.value).toContain("探しています");
    await flush();
    expect(session.view(track, 0, false, true)?.value).toContain("歌い出し");
    expect(session.view(track, 5100, true, true)?.name).toContain("一時停止");
    expect(session.view(track, 5100, true, true)?.value).toContain("**▶ second test**");
    expect(session.view(track, 2000, false, true)?.value).toContain("**▶ first test**");
    expect(session.view(track, 7100, false, true)?.value).toContain("間奏");
    expect(lookup).toHaveBeenCalledTimes(1);
    session.dispose();
    expect(session.view(track, 2000, false, true)).toBeNull();
  });
  it("discards delayed old song results after track change, OFF or disposal", async () => {
    let finishOld!: (result: LyricsResult) => void;
    const lookup = vi.fn().mockReturnValueOnce(new Promise<LyricsResult>((resolve) => { finishOld = resolve; })).mockResolvedValue({ status: "instrumental" });
    const session = new MusicLyricsSession(lookup);
    session.toggle(); session.sync(track); await flush();
    session.sync({ ...track, identifier: "next", title: "Next" }); await flush();
    finishOld(synced); await flush();
    expect(session.view({ ...track, identifier: "next", title: "Next" }, 5000, false, true)?.value).toContain("インストゥルメンタル");
    session.toggle(); await flush();
    expect(session.view(track, 0, false, true)).toBeNull();
  });
  it("shows missing, offline and connection status and escapes external formatting", async () => {
    const session = new MusicLyricsSession(async () => ({ ...synced, lines: [{ timeMs: 0, text: "**test** @everyone" }] }));
    session.toggle(); session.sync(track); await flush();
    const value = session.view(track, 0, false, true)!.value;
    expect(value).not.toContain("@everyone");
    expect(value).toContain("\\*\\*test\\*\\*");
    expect(session.view(track, 0, false, false)?.value).toContain("接続");
    expect(value.length).toBeLessThanOrEqual(1024);
    const unavailable = new MusicLyricsSession(async () => { throw new Error("offline"); });
    unavailable.toggle(); unavailable.sync(track); await flush(); await flush();
    expect(unavailable.view(track, 0, false, true)?.value).toContain("再生はそのまま");
  });
});
