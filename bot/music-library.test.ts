import { describe, expect, it, vi } from "vitest";
import { MessageFlags } from "discord.js";
import type { LocalAudioTrack } from "./local-audio";
import { consumeLocalMusicSelection, createLocalMusicSelection, getLocalMusicSelection, localMusicSelectionPage } from "./music-library";
import { sendPublicMusicPanel } from "./music-public-panel";
import { commands } from "./commands";

function session(count = 61) {
  return createLocalMusicSelection({ userId: "u", guildId: "g", voiceChannelId: "v", tracks: Array.from({ length: count }, (_, index) => ({ id: `id-${index}`, title: `曲 ${index}`, artist: "作者", durationMs: 65000, format: "m4a" } as LocalAudioTrack)) }, 100);
}
describe("simple music controls", () => {
  it("exposes only four commands and no ID entry fields", () => {
    const music = commands.find((item) => item.name === "music")!;
    expect(music.options?.map((option) => option.name)).toEqual(["upload", "local", "play", "panel"]);
    expect(JSON.stringify(music)).not.toContain('"name":"id"');
  });
  it("shows song names and metadata and can reach every track", () => {
    const value = session();
    const first = localMusicSelectionPage(value);
    expect(first.components[0].toJSON().components[0]).toMatchObject({ options: expect.arrayContaining([expect.objectContaining({ label: "曲 0", description: "作者 · 1:05 · M4A" })]) });
    expect(first.components[0].toJSON().components[0]).toHaveProperty("options.length", 25);
    localMusicSelectionPage(value, 1);
    const third = localMusicSelectionPage(value, 1);
    expect(third.components[0].toJSON().components[0]).toHaveProperty("options.length", 11);
    expect(value.page).toBe(2);
    localMusicSelectionPage(value, 1);
    expect(value.page).toBe(2);
  });
  it("requires the owner and guild and rejects expired lists", () => {
    const value = session();
    expect(getLocalMusicSelection(value.id, "other", "g", 101)).toBeNull();
    expect(getLocalMusicSelection(value.id, "u", "other", 101)).toBeNull();
    expect(getLocalMusicSelection(value.id, "u", "g", 101)).toBe(value);
    expect(getLocalMusicSelection(value.id, "u", "g", 600100)).toBeNull();
  });
  it("rejects options outside the current page and consumes the list before playback", () => {
    const value = session();
    expect(consumeLocalMusicSelection(value, "id-60")).toBeNull();
    expect(consumeLocalMusicSelection(value, "id-0")?.title).toBe("曲 0");
    expect(getLocalMusicSelection(value.id, "u", "g", 101)).toBeNull();
  });
  it("sends a new public panel rather than editing an ephemeral selector", async () => {
    const followUp = vi.fn(async () => ({} as never));
    await sendPublicMusicPanel({ followUp }, { content: "panel", flags: MessageFlags.Ephemeral });
    expect(followUp).toHaveBeenCalledWith({ content: "panel", flags: [], allowedMentions: { parse: [] } });
  });
});
