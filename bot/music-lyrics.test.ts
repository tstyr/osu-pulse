import { afterEach, describe, expect, it, vi } from "vitest";
import { createLyricsLookup, lyricsLineIndex, lyricsMetadata, parseLrc, selectLyricsRecord } from "./music-lyrics";

const track = { title: "Test Song", author: "Test Artist", duration: 120_000 };
// Original test text, not song lyrics.
const record = { id: 1, trackName: track.title, artistName: track.author, duration: 120, instrumental: false, syncedLyrics: "[00:01.00]test first\n[00:05.00]test second\n[00:08.00]" };
afterEach(() => { vi.useRealTimers(); });

describe("timed lyric parser", () => {
  it("sorts multiple timestamps, fractions, offsets, translations and empty instrumental cues", () => {
    const lines = parseLrc("[ar:ignored]\n[offset:+100]\n[00:05.2][00:10.250] test repeat\n[00:01]test start\n[00:05.2]translation\n[00:08.000]\n[00:99]invalid");
    expect(lines).toEqual([{ timeMs: 1100, text: "test start" }, { timeMs: 5300, text: "test repeat / translation" }, { timeMs: 8100, text: "" }, { timeMs: 10350, text: "test repeat" }]);
    expect(lyricsLineIndex(lines, 1000)).toBe(-1);
    expect(lyricsLineIndex(lines, 5300)).toBe(1);
    expect(lyricsLineIndex(lines, 12000)).toBe(3);
    expect(lyricsLineIndex(lines, 1100)).toBe(0); // seek back/loop
    expect(lyricsLineIndex(lines, Number.NaN)).toBe(-1);
  });
  it("rejects plain text, excessive data and strips word timing tags", () => {
    expect(parseLrc("unsynced test text")).toEqual([]);
    expect(parseLrc("x".repeat(1_000_001))).toEqual([]);
    expect(parseLrc("[00:01.001]<00:01.001>test <00:01.200>word")[0].text).toBe("test word");
  });
});

describe("metadata matching", () => {
  it("cleans only common wrappers and Topic, not the real version title", () => {
    expect(lyricsMetadata({ ...track, title: "Test Artist - Test Song (Official Music Video)", author: "Test Artist - Topic" })).toMatchObject({ title: "Test Song", artist: "Test Artist" });
    expect(lyricsMetadata({ ...track, title: "Test Song (Live)" }).title).toContain("Live");
  });
  it("refuses wrong artist, version, duration and ambiguous artist-less matches", () => {
    expect(selectLyricsRecord([record], track)?.id).toBe(1);
    expect(selectLyricsRecord([{ ...record, artistName: "Someone Else" }], track)).toBeNull();
    expect(selectLyricsRecord([{ ...record, duration: 90 }], track)).toBeNull();
    expect(selectLyricsRecord([{ ...record, trackName: "Test Song Live" }], track)).toBeNull();
    expect(selectLyricsRecord([record, { ...record, id: 2, artistName: "Other" }], { ...track, author: "Unknown artist" })).toBeNull();
    expect(selectLyricsRecord([{ ...record, id: "1" }], track)).toBeNull();
  });
});

describe("LRCLIB lookup", () => {
  it("coalesces and caches requests, sends no guild IDs/paths and uses synced cues", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json([record]));
    const lookup = createLyricsLookup(fetcher);
    const [first, second] = await Promise.all([lookup(track), lookup(track)]);
    expect(first).toEqual(second);
    expect(first.status).toBe("synced");
    expect(await lookup(track)).toEqual(first);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, options] = fetcher.mock.calls[0];
    expect(String(url)).toBe("https://lrclib.net/api/search?track_name=Test+Song&artist_name=Test+Artist");
    expect(options).toMatchObject({ redirect: "error", headers: { "User-Agent": expect.stringContaining("osu-pulse") } });
  });
  it("does not invent timing for plain lyrics or request live audio", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json([{ ...record, syncedLyrics: null }]));
    const lookup = createLyricsLookup(fetcher);
    expect(await lookup({ ...track, isStream: true })).toEqual({ status: "missing" });
    expect(fetcher).not.toHaveBeenCalled();
    expect(await lookup(track)).toEqual({ status: "missing" });
  });
  it("honors Retry-After globally, without immediate retries for another song", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("busy", { status: 429, headers: { "Retry-After": "120" } }));
    const lookup = createLyricsLookup(fetcher, () => 1000);
    expect(await lookup(track)).toEqual({ status: "unavailable" });
    expect(await lookup({ ...track, title: "Another" })).toEqual({ status: "unavailable" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("handles bounded bodies, bad JSON and network failures without failing audio", async () => {
    for (const response of [new Response("{bad"), new Response("x".repeat(1_000_001)), Response.json([{ ...record, instrumental: true }])]) {
      const result = await createLyricsLookup(vi.fn<typeof fetch>().mockResolvedValue(response))(track);
      expect(["unavailable", "instrumental"]).toContain(result.status);
    }
    expect(await createLyricsLookup(vi.fn<typeof fetch>().mockRejectedValue(new Error("offline")))(track)).toEqual({ status: "unavailable" });
  });
});
