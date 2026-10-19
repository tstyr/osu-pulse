import { rename, writeFile } from "node:fs/promises";

// Run as the app user, after public HTTPS/login verification and tunnel shutdown.
// No environment/secrets are rewritten, and no Gateway restart is necessary.
const destination = "/opt/osu-pulse/app/work/public-web-url.txt";
const temporary = `${destination}.${process.pid}.new`;
const response = await fetch("http://127.0.0.1:3000/api/health", {
  signal: AbortSignal.timeout(15_000),
});
if (!response.ok || (await response.json()).ok !== true) {
  throw new Error("Web health failed; public URL was not changed");
}
await writeFile(temporary, "https://161.33.169.72\n", { mode: 0o600, flag: "wx" });
await rename(temporary, destination);
console.log("Published HTTPS origin updated; Web/Bot services were not restarted.");
