import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MessageFlags, type ButtonInteraction, type ChatInputCommandInteraction } from "discord.js";
import type { LavalinkManager, Player } from "lavalink-client";

const mocks = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock("./music-lyrics", async (importOriginal) => ({ ...await importOriginal<typeof import("./music-lyrics")>(), lookupMusicLyrics: mocks.lookup }));
vi.mock("../src/db/feature-repository", () => ({}));
vi.mock("../src/db/music-repository", () => ({}));
vi.mock("./media-execution", () => ({ stopYtDlpProxy: vi.fn() }));
import { destroyMusicPanels, handleMusicButton, handleMusicCommand } from "./music";

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-01T12:00:00Z"));
  mocks.lookup.mockResolvedValue({ status: "synced", sourceId: 1, lines: [
    { timeMs: 1000, text: "test first cue" }, { timeMs: 5000, text: "test second cue" },
  ] });
});
afterEach(() => { destroyMusicPanels(); vi.useRealTimers(); vi.resetAllMocks(); });

async function panelFixture() {
  const message = { id: "shared", edit: vi.fn(async (_payload: unknown) => { void _payload; }) };
  const player = { guildId: "g", voiceChannelId: "v", connected: true, playing: true, paused: false, position: 0, volume: 20, repeatMode: "off",
    queue: { current: { info: { identifier: "track", title: "Test Song", author: "Test Artist", duration: 120000, sourceName: "http", uri: "local-audio:test" } }, tracks: [] } };
  const manager = { getPlayer: () => player as unknown as Player } as unknown as LavalinkManager;
  const command = { guildId: "g", channelId: "c", options: { getSubcommand: () => "panel" }, deferReply: vi.fn(), editReply: vi.fn(async () => message) } as unknown as ChatInputCommandInteraction;
  await handleMusicCommand(command, manager);
  const button = { guildId: "g", customId: "music-panel:g:lyrics", message, user: { id: "u" }, member: { voice: { channelId: "v" } }, deferUpdate: vi.fn(), reply: vi.fn() } as unknown as ButtonInteraction;
  return { message, player, manager, command, button };
}

function lastField(message: { edit: ReturnType<typeof vi.fn> }) {
  const payload = message.edit.mock.calls.at(-1)?.[0];
  return payload?.embeds[0].toJSON().fields.find((field: { name: string }) => field.name.startsWith("同期歌詞"));
}

describe("lyrics button → lookup → shared panel", () => {
  it("edits the same public panel, follows seek/pause and stops on OFF", async () => {
    const { message, player, manager, command, button } = await panelFixture();
    expect(command.deferReply).toHaveBeenCalledWith(); // public, not ephemeral
    expect(mocks.lookup).not.toHaveBeenCalled();
    await handleMusicButton(button, manager);
    expect(lastField(message).value).toContain("探しています");
    player.position = 2000;
    await vi.advanceTimersByTimeAsync(3000);
    expect(lastField(message).value).toContain("**▶ test first cue**");
    expect(message.edit).toHaveBeenCalledTimes(2);
    player.position = 5200; player.paused = true;
    await vi.advanceTimersByTimeAsync(3000);
    expect(lastField(message).name).toContain("一時停止");
    expect(lastField(message).value).toContain("**▶ test second cue**");
    const count = message.edit.mock.calls.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(message.edit).toHaveBeenCalledTimes(count); // paused unchanged: no REST edits
    player.position = 2000; player.paused = false;
    await vi.advanceTimersByTimeAsync(1000);
    expect(lastField(message).value).toContain("**▶ test first cue**");
    await handleMusicButton(button, manager);
    expect(lastField(message)).toBeUndefined();
    expect(message.edit.mock.calls.at(-1)?.[0]).toMatchObject({ allowedMentions: { parse: [] } });
    expect(mocks.lookup).toHaveBeenCalledTimes(1);
  });

  it("requires the same voice channel and cleans up a deleted message", async () => {
    const { message, manager, button } = await panelFixture();
    const outsider = { ...button, member: { voice: { channelId: "other" } } } as unknown as ButtonInteraction;
    await handleMusicButton(outsider, manager);
    expect(button.reply).toHaveBeenCalledWith(expect.objectContaining({ flags: MessageFlags.Ephemeral }));
    expect(mocks.lookup).not.toHaveBeenCalled();
    await handleMusicButton(button, manager);
    message.edit.mockRejectedValueOnce({ code: 10008 });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      await vi.advanceTimersByTimeAsync(3000);
      const count = message.edit.mock.calls.length;
      await vi.advanceTimersByTimeAsync(30000);
      expect(message.edit).toHaveBeenCalledTimes(count);
    } finally { warn.mockRestore(); }
  });
});
