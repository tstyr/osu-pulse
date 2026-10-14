import { randomBytes } from "node:crypto";
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, StringSelectMenuBuilder } from "discord.js";
import type { LocalAudioTrack } from "./local-audio";

const PAGE_SIZE = 25;
const TTL = 10 * 60_000;
type Session = { id: string; userId: string; guildId: string; voiceChannelId: string; tracks: LocalAudioTrack[]; page: number; expiresAt: number };
const sessions = new Map<string, Session>();

export function createLocalMusicSelection(input: Omit<Session, "id" | "page" | "expiresAt">, now = Date.now()) {
  for (const [id, session] of sessions) if (session.expiresAt <= now) sessions.delete(id);
  if (sessions.size >= 500) sessions.delete(sessions.keys().next().value!);
  const session = { ...input, id: randomBytes(12).toString("hex"), page: 0, expiresAt: now + TTL };
  sessions.set(session.id, session);
  return session;
}

export function getLocalMusicSelection(id: string, userId: string, guildId: string | null, now = Date.now()) {
  const session = sessions.get(id);
  if (!session || session.userId !== userId || session.guildId !== guildId || session.expiresAt <= now) return null;
  return session;
}

export function localMusicSelectionPage(session: Session, direction = 0) {
  const pages = Math.max(1, Math.ceil(session.tracks.length / PAGE_SIZE));
  session.page = Math.max(0, Math.min(pages - 1, session.page + direction));
  const tracks = session.tracks.slice(session.page * PAGE_SIZE, (session.page + 1) * PAGE_SIZE);
  const select = new StringSelectMenuBuilder().setCustomId(`music-local:${session.id}:select`).setPlaceholder("曲名から音源を選択")
    .addOptions(tracks.map((track) => ({ label: track.title.slice(0, 100) || "無題", value: track.id,
      description: `${track.artist} · ${Math.floor(track.durationMs / 60000)}:${String(Math.floor(track.durationMs / 1000) % 60).padStart(2, "0")} · ${track.format.toUpperCase()}`.slice(0, 100) })));
  return {
    embeds: [new EmbedBuilder().setTitle("PCローカル音源を選択").setDescription(`${session.tracks.length}曲 · ${session.page + 1}/${pages}ページ\n選んだ曲を再生・キュー追加します。再生パネルはチャンネル全体に表示します。`)],
    components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select), new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId(`music-local:${session.id}:prev`).setLabel("前へ").setStyle(ButtonStyle.Secondary).setDisabled(session.page === 0),
      new ButtonBuilder().setCustomId(`music-local:${session.id}:next`).setLabel("次へ").setStyle(ButtonStyle.Secondary).setDisabled(session.page === pages - 1),
    )], allowedMentions: { parse: [] as never[] },
  };
}

export function consumeLocalMusicSelection(session: Session, trackId: string) {
  // Only a displayed option can be consumed; remove before async playback to prevent doubles.
  const track = session.tracks.slice(session.page * PAGE_SIZE, (session.page + 1) * PAGE_SIZE).find((track) => track.id === trackId);
  if (track) sessions.delete(session.id);
  return track ?? null;
}
