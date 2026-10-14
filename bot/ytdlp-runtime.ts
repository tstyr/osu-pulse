import { access, readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export async function resolveYtDlpBinary(environment: Readonly<Record<string, string | undefined>> = process.env, platform = process.platform) {
  const configured = environment.YT_DLP_PATH?.trim();
  if (configured) return configured;
  if (platform !== "win32") return "yt-dlp";
  // Scheduled tasks can retain PATH from before WinGet installed the tool.
  // Inspect only its known installation locations, without executing a shell.
  const local = environment.LOCALAPPDATA || join(homedir(), "AppData", "Local");
  const root = join(local, "Microsoft", "WinGet");
  const candidates = [join(root, "Links", "yt-dlp.exe")];
  try {
    const packages = await readdir(join(root, "Packages"), { withFileTypes: true });
    for (const entry of packages.filter((entry) => entry.isDirectory() && entry.name.startsWith("yt-dlp.yt-dlp_")).sort((a, b) => a.name.localeCompare(b.name))) {
      candidates.push(join(root, "Packages", entry.name, "yt-dlp.exe"));
    }
  } catch { /* PATH remains the fallback for non-WinGet installations. */ }
  for (const candidate of candidates) {
    try { await access(candidate); return candidate; } catch { /* Check next known location. */ }
  }
  return "yt-dlp";
}

export function youtubeRuntimeArgs(environment: Readonly<Record<string, string | undefined>> = process.env, nodeBinary = process.execPath) {
  // Let yt-dlp select its maintained client set; embedded-only clients can fail.
  const client = environment.YT_DLP_YOUTUBE_CLIENT?.trim() || "default";
  return ["--js-runtimes", `node:${nodeBinary}`, "--extractor-args", `youtube:player_client=${client}`];
}
