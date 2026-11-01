import { escapeMarkdown } from "discord.js";
import { lyricsLineIndex, type LyricsResult, type LyricsTrack } from "./music-lyrics";

type PlaybackTrack = LyricsTrack & { identifier: string };
export type LyricsView = { name: string; value: string };

function safeLine(text: string) {
  // Embeds cannot invoke mentions, and markup in external lyrics is not trusted.
  return escapeMarkdown(text.replace(/@/g, "＠").replace(/[\u0000-\u001f\u007f]/g, " ")).slice(0, 280);
}

/** One opt-in session per guild panel; never runs its own audio clock. */
export class MusicLyricsSession {
  enabled = false;
  private key = "";
  private generation = 0;
  private result: LyricsResult | { status: "loading" } = { status: "loading" };

  constructor(private readonly lookup: (track: LyricsTrack) => Promise<LyricsResult>) {}

  toggle() {
    this.enabled = !this.enabled;
    this.resetTrack();
  }

  resetTrack() {
    this.generation++;
    this.key = "";
    this.result = { status: "loading" };
  }

  dispose() { this.enabled = false; this.resetTrack(); }

  sync(track: PlaybackTrack | null) {
    if (!this.enabled) return;
    const key = track ? JSON.stringify([track.identifier, track.title, track.author, track.duration]) : "";
    if (this.key === key) return;
    this.resetTrack();
    this.key = key;
    if (!track) return;
    if (track.isStream) { this.result = { status: "missing" }; return; }
    const generation = this.generation;
    void Promise.resolve().then(() => this.lookup(track)).then((result) => {
      if (this.enabled && this.generation === generation) this.result = result;
    }).catch(() => {
      if (this.enabled && this.generation === generation) this.result = { status: "unavailable" };
    });
  }

  view(track: PlaybackTrack | null, positionMs: number, paused: boolean, connected: boolean): LyricsView | null {
    if (!this.enabled) return null;
    this.sync(track);
    const name = `同期歌詞${paused ? " · 一時停止" : ""}`;
    if (!track) return { name, value: "次の曲を待っています。" };
    if (!connected) return { name, value: "音声接続の復旧を待っています。" };
    if (this.result.status === "loading") return { name, value: "同期歌詞を探しています…" };
    if (this.result.status === "missing") return { name, value: "この曲の同期歌詞は見つかりませんでした。ライブ音源・別バージョンには未対応の場合があります。" };
    if (this.result.status === "unavailable") return { name, value: "歌詞サービスへ接続できませんでした。歌詞をOFF→ONにして再試行できます。再生はそのまま続きます。" };
    if (this.result.status === "instrumental") return { name, value: "歌詞なし（インストゥルメンタル）として登録されています。" };
    const { lines, sourceId } = this.result;
    const index = lyricsLineIndex(lines, positionMs);
    const current = index >= 0 ? lines[index] : null;
    const previous = index > 0 ? lines[index - 1] : null;
    const next = lines[index + 1];
    const context = [previous?.text ? safeLine(previous.text) : null,
      `**▶ ${current ? safeLine(current.text) || "♪ 間奏" : "♪ 歌い出しを待っています"}**`,
      next?.text ? safeLine(next.text) : null].filter(Boolean).join("\n");
    return { name, value: `${context}\n[歌詞提供: LRCLIB](https://lrclib.net/api/get/${sourceId}) · 行同期（最大約3秒間隔）` };
  }
}
