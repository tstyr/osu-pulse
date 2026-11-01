/** Timed lyrics are fetched only after a listener opts in. No audio/IDs are sent. */
export type LyricsTrack = { title: string; author?: string; duration: number; isStream?: boolean };
export type LyricsLine = { timeMs: number; text: string };
export type LyricsResult =
  | { status: "synced"; lines: LyricsLine[]; sourceId: number }
  | { status: "instrumental" }
  | { status: "missing" }
  | { status: "unavailable" };

const MAX_RESPONSE_BYTES = 1_000_000;
const MAX_LINES = 2_000;

export function parseLrc(lrc: string): LyricsLine[] {
  if (lrc.length > MAX_RESPONSE_BYTES) return [];
  const offset = Number(/\[offset:([+-]?\d+)\]/i.exec(lrc)?.[1] ?? 0);
  const entries: LyricsLine[] = [];
  for (const line of lrc.split(/\r?\n/).slice(0, MAX_LINES)) {
    const stamps = [...line.matchAll(/\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g)];
    if (!stamps.length) continue;
    const text = line.slice((stamps.at(-1)?.index ?? 0) + stamps.at(-1)![0].length)
      .replace(/<\d{1,3}:\d{2}(?:\.\d{1,3})?>/g, "").trim().slice(0, 400);
    for (const stamp of stamps) {
      if (entries.length >= MAX_LINES) return [];
      const timeMs = Number(stamp[1]) * 60_000 + Number(stamp[2]) * 1_000
        + Number((stamp[3] ?? "0").padEnd(3, "0")) + offset;
      entries.push({ timeMs: Math.max(0, timeMs), text });
    }
  }
  // Translations at the same timestamp remain a single cue, not flickering lines.
  const grouped = new Map<number, string[]>();
  for (const { timeMs, text } of entries) {
    const texts = grouped.get(timeMs) ?? [];
    if (text && !texts.includes(text)) texts.push(text);
    grouped.set(timeMs, texts);
  }
  const lines = [...grouped].sort(([a], [b]) => a - b).map(([timeMs, texts]) => ({ timeMs, text: texts.join(" / ").slice(0, 400) }));
  return lines.some((line) => line.text) ? lines : [];
}

export function lyricsLineIndex(lines: LyricsLine[], positionMs: number) {
  if (!Number.isFinite(positionMs)) return -1;
  let low = 0, high = lines.length - 1, found = -1;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    if (lines[mid].timeMs <= positionMs) { found = mid; low = mid + 1; }
    else high = mid - 1;
  }
  return found;
}

function normalize(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export function lyricsMetadata(track: LyricsTrack) {
  let artist = (track.author ?? "").replace(/\s*[-–—]\s*Topic$/i, "").replace(/公式(?:チャンネル)?$|\s*official(?:\s+(?:channel|music))?$/i, "").trim();
  let title = track.title.replace(/\.(?:flac|wav|mp3|m4a)$/i, "")
    .replace(/[【\[(（](?:official[^】\])）]*|music video|lyrics?[^】\])）]*|audio|mv|pv|\d{3,4}p|東方ヴォーカルMV|Vo[:：][^】\])）]*)[】\])）]/gi, " ").trim();
  const split = /^(.*?)\s+[-–—]\s+(.+)$/.exec(title);
  if (split && normalize(split[1]) && (normalize(split[1]) === normalize(artist) || /unknown|youtube|提供|records|channel/i.test(artist) || !artist)) {
    artist = split[1].trim(); title = split[2].trim();
  }
  title = title.replace(/\s+/g, " ").trim().slice(0, 200);
  artist = artist.replace(/\s+/g, " ").slice(0, 200);
  if (/^(unknown(?: artist)?|不明|various artists)$/i.test(artist)) artist = "";
  return { title, artist, durationSeconds: track.duration / 1_000 };
}

type LyricsRecord = { id: number; trackName: string; artistName: string; duration: number; instrumental: boolean; syncedLyrics: string | null };

export function selectLyricsRecord(payload: unknown, track: LyricsTrack): LyricsRecord | null {
  if (!Array.isArray(payload)) return null;
  const meta = lyricsMetadata(track);
  const matches = payload.slice(0, 20).filter((row): row is LyricsRecord => {
    if (!row || typeof row !== "object") return false;
    return Number.isSafeInteger(row.id) && row.id > 0 && typeof row.trackName === "string"
      && typeof row.artistName === "string" && typeof row.duration === "number" && Number.isFinite(row.duration)
      && typeof row.instrumental === "boolean" && (typeof row.syncedLyrics === "string" || row.syncedLyrics === null)
      && normalize(row.trackName) === normalize(meta.title)
      && (!meta.artist || normalize(row.artistName) === normalize(meta.artist))
      && Math.abs(row.duration - meta.durationSeconds) <= 5;
  });
  // Without artist metadata, an ambiguous title must not select another artist.
  if (!meta.artist && new Set(matches.map((row) => normalize(row.artistName))).size !== 1) return null;
  return matches.sort((a, b) => Number(Boolean(b.syncedLyrics)) - Number(Boolean(a.syncedLyrics))
    || Math.abs(a.duration - meta.durationSeconds) - Math.abs(b.duration - meta.durationSeconds))[0] ?? null;
}

/** Bounded RAM cache + coalescing + global sequential requests and Retry-After. */
export function createLyricsLookup(fetcher: typeof fetch = fetch, now = Date.now) {
  const cache = new Map<string, { expires: number; value: LyricsResult; bytes: number }>();
  let cacheBytes = 0;
  const pending = new Map<string, Promise<LyricsResult>>();
  let tail = Promise.resolve();
  let nextRequestAt = 0;
  let blockedUntil = 0;
  async function request(track: LyricsTrack): Promise<LyricsResult> {
    if (now() < blockedUntil) return { status: "unavailable" };
    const wait = nextRequestAt - now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    try {
      const url = new URL("https://lrclib.net/api/search");
      // Only song metadata; never guild/user IDs, URLs, local paths or audio.
      const metadata = lyricsMetadata(track);
      url.searchParams.set("track_name", metadata.title);
      if (metadata.artist) url.searchParams.set("artist_name", metadata.artist);
      const response = await fetcher(url, {
        headers: { "User-Agent": "osu-pulse/0.2.0 (https://github.com/tstyr/osu-pulse)", Accept: "application/json" },
        signal: controller.signal, redirect: "error",
      });
      if (response.status === 429 || response.status === 503) {
        const retry = response.headers.get("retry-after");
        const seconds = retry === null ? 60 : Number(retry);
        const delay = Number.isFinite(seconds) ? Math.max(1_000, seconds * 1_000) : Math.max(1_000, Date.parse(retry!) - now() || 60_000);
        blockedUntil = now() + delay + Math.random() * delay * 0.3;
        await response.body?.cancel();
        return { status: "unavailable" };
      }
      if (!response.ok) { await response.body?.cancel(); return { status: "unavailable" }; }
      if (Number(response.headers.get("content-length")) > MAX_RESPONSE_BYTES) {
        await response.body?.cancel(); return { status: "unavailable" };
      }
      const reader = response.body?.getReader();
      if (!reader) return { status: "unavailable" };
      const chunks: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_RESPONSE_BYTES) { await reader.cancel(); return { status: "unavailable" }; }
        chunks.push(value);
      }
      const row = selectLyricsRecord(JSON.parse(Buffer.concat(chunks).toString("utf8")), track);
      if (!row) return { status: "missing" };
      if (row.instrumental) return { status: "instrumental" };
      const lines = parseLrc(row.syncedLyrics ?? "");
      return lines.length ? { status: "synced", lines, sourceId: row.id } : { status: "missing" };
    } catch {
      return { status: "unavailable" };
    } finally {
      clearTimeout(timeout);
      nextRequestAt = now() + 300;
    }
  }
  return (track: LyricsTrack): Promise<LyricsResult> => {
    if (track.isStream || !Number.isFinite(track.duration) || track.duration <= 0 || track.duration > 3_600_000) return Promise.resolve({ status: "missing" });
    const meta = lyricsMetadata(track);
    if (!normalize(meta.title)) return Promise.resolve({ status: "missing" });
    const key = JSON.stringify(meta);
    const hit = cache.get(key);
    if (hit && hit.expires > now()) return Promise.resolve(hit.value);
    const inFlight = pending.get(key);
    if (inFlight) return inFlight;
    if (pending.size >= 20) return Promise.resolve({ status: "unavailable" });
    const result = tail.then(() => request(track));
    tail = result.then(() => undefined, () => undefined);
    pending.set(key, result);
    void result.then((value) => {
      pending.delete(key);
      const existing = cache.get(key);
      if (existing) { cacheBytes -= existing.bytes; cache.delete(key); }
      const bytes = JSON.stringify(value).length * 2;
      while (cache.size && (cache.size >= 100 || cacheBytes + bytes > 4_000_000)) {
        const oldest = cache.keys().next().value!;
        cacheBytes -= cache.get(oldest)!.bytes;
        cache.delete(oldest);
      }
      if (bytes <= 4_000_000) {
        cacheBytes += bytes;
        cache.set(key, { value, bytes, expires: now() + (value.status === "synced" ? 3_600_000 : value.status === "unavailable" ? 30_000 : 600_000) });
      }
    });
    return result;
  };
}

export const lookupMusicLyrics = createLyricsLookup();
