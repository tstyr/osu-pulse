import { afterEach, describe, expect, it, vi } from "vitest";
import { MessageFlags, type ChatInputCommandInteraction, type StringSelectMenuInteraction } from "discord.js";
import type { LavalinkManager, Player, Track } from "lavalink-client";

const mocks = vi.hoisted(() => ({ list: vi.fn(), find: vi.fn(), proxy: vi.fn(), state: vi.fn(), save: vi.fn() }));
vi.mock("./media-execution", () => ({ listLocalAudioTracks: mocks.list, findLocalAudioTrack: mocks.find, localAudioProxyUrl: mocks.proxy, stopYtDlpProxy: vi.fn() }));
vi.mock("../src/db/feature-repository", () => ({ saveMusicQueue: mocks.save, deleteMusicQueue: vi.fn() }));
vi.mock("../src/db/music-repository", () => ({ saveMusicPlaybackState: mocks.state }));
import { destroyMusicPanels, handleMusicCommand, handleMusicSelect } from "./music";

afterEach(() => { destroyMusicPanels(); vi.resetAllMocks(); });
describe("local library to public playback panel", () => {
  it("selects by title, resolves internally and publishes a separate public panel", async () => {
    const local = { id: "abcd", title: "幻想コネクト", artist: "作者", originalFilename: "幻想コネクト.wav", durationMs: 65000, format: "m4a" };
    mocks.list.mockResolvedValue([local]); mocks.find.mockResolvedValue(local); mocks.proxy.mockResolvedValue("http://localhost/audio");
    const editReply = vi.fn(async (...args: unknown[]) => { void args; return {}; });
    const command = { guildId: "g", channelId: "c", user: { id: "u" }, member: { voice: { channelId: "v" } },
      options: { getSubcommand: () => "local", getString: () => "幻想" }, deferReply: vi.fn(async () => undefined), editReply, reply: vi.fn() } as unknown as ChatInputCommandInteraction;
    await handleMusicCommand(command, null);
    expect(command.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    const selector = editReply.mock.calls.at(-1)![0] as unknown as { components: { toJSON: () => { components: { custom_id: string }[] } }[] };
    const customId = selector.components[0].toJSON().components[0].custom_id;
    const track = { info: { identifier: "http", sourceName: "http", title: "temporary", duration: 65000, uri: "http://localhost/audio" } } as unknown as Track;
    const queue = { current: null as Track | null, tracks: [] as Track[], add: vi.fn((item: Track) => queue.tracks.push(item)) };
    const player = { guildId: "g", voiceChannelId: "v", textChannelId: "c", connected: false, playing: false, paused: false, position: 0, volume: 20, repeatMode: "off",
      queue, node: { stats: { frameStats: null, uptime: 0 } }, ping: { ws: 1 }, search: vi.fn(async () => ({ tracks: [track] })),
      connect: vi.fn(async () => { player.connected = true; }), play: vi.fn(async () => { player.playing = true; queue.current = queue.tracks.shift()!; }) };
    const manager = { getPlayer: () => player as unknown as Player } as unknown as LavalinkManager;
    const followUp = vi.fn(async (...args: unknown[]) => { void args; return { id: "public", edit: vi.fn() }; });
    const selection = { ...command, customId, values: ["abcd"], isButton: () => false, deferUpdate: vi.fn(async () => undefined), followUp } as unknown as StringSelectMenuInteraction;
    await handleMusicSelect(selection, manager);
    expect(player.play).toHaveBeenCalledTimes(1);
    expect(track.info.title).toBe("幻想コネクト");
    expect(followUp).toHaveBeenCalledWith(expect.objectContaining({ flags: [], allowedMentions: { parse: [] } }));
    expect(mocks.state).toHaveBeenCalled();
    const publicPayload = followUp.mock.calls[0][0] as unknown as { components: { toJSON: () => unknown }[] };
    expect(JSON.stringify(publicPayload.components.map((row) => row.toJSON()))).toContain("ローカル音源を選ぶ");
  });
});
