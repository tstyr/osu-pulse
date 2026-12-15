import { spawn } from 'node:child_process';
import { rename, writeFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { isIP } from 'node:net';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';

const configDirectory = '/opt/osu-pulse/runtime/cloudflared';
const urlFile = 'work/public-web-url.txt';
const proxyPort = 13002;
let publicHost;
let stopping = false;
const budgets = new Map();
const HOP_HEADERS = ['connection', 'keep-alive', 'proxy-connection', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade'];

function endToEndHeaders(headers) {
  const result = { ...headers };
  for (const key of String(result.connection ?? '').split(',')) delete result[key.trim().toLowerCase()];
  for (const key of HOP_HEADERS) delete result[key];
  return result;
}

// This listener is reachable only on Xubuntu's loopback, and this Quick
// Tunnel is its public edge. Use the IP set by Cloudflare, not incoming XFF.
const proxy = createServer((incoming, outgoing) => {
  const ip = incoming.headers['cf-connecting-ip'];
  if (incoming.headers.host !== publicHost || typeof ip !== 'string' || !isIP(ip)) {
    outgoing.writeHead(400).end();
    return;
  }
  const now = Date.now();
  if (budgets.size >= 4096) {
    for (const [address, bucket] of budgets) {
      if (bucket.expires <= now) budgets.delete(address);
    }
  }
  const previous = budgets.get(ip);
  const bucket = previous && previous.expires > now ? previous : { expires: now + 5000, requests: 0 };
  if ((!previous && budgets.size >= 4096) || ++bucket.requests > 120) {
    outgoing.writeHead(429, { 'Retry-After': '5' }).end();
    return;
  }
  budgets.set(ip, bucket);
  const headers = { ...endToEndHeaders(incoming.headers), host: publicHost, 'x-forwarded-host': publicHost,
    'x-forwarded-proto': 'https', 'x-forwarded-for': ip, 'x-real-ip': ip };
  delete headers.forwarded;
  delete headers['x-forwarded-port'];
  const upstream = request({ hostname: '127.0.0.1', port: 3000, path: incoming.url, method: incoming.method, headers }, (reply) => {
    outgoing.writeHead(reply.statusCode ?? 502, endToEndHeaders(reply.headers));
    reply.on('error', () => outgoing.destroy());
    reply.pipe(outgoing);
  });
  upstream.setTimeout(100_000, () => upstream.destroy());
  upstream.on('error', () => {
    if (outgoing.headersSent) outgoing.destroy();
    else outgoing.writeHead(502).end();
  });
  outgoing.on('close', () => { if (!outgoing.writableFinished) upstream.destroy(); });
  incoming.pipe(upstream);
});
await new Promise((resolve, reject) => {
  proxy.once('error', reject);
  proxy.listen(proxyPort, '127.0.0.1', resolve);
});

const connector = spawn(`${configDirectory}/cloudflared`, [
  'tunnel', '--no-autoupdate', '--protocol', 'http2', '--metrics', '127.0.0.1:20242',
  '--url', `http://127.0.0.1:${proxyPort}`,
], { stdio: ['ignore', 'inherit', 'pipe'] });

async function publishWhenReachable(host) {
  const origin = `https://${host}`;
  // Allow the hostname to propagate before priming the site's DNS cache.
  await delay(20_000);
  for (let attempt = 0; attempt < 24 && !stopping; attempt++) {
    try {
      const response = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(6500), redirect: 'error' });
      if (response.ok && (await response.json()).database === 'connected' && !stopping) {
        const temporary = `${urlFile}.${process.pid}.tmp`;
        await writeFile(temporary, `${origin}\n`, { mode: 0o600 });
        await rename(temporary, urlFile);
        console.log(`Public URL ready: ${origin}`);
        return;
      }
      await response.body?.cancel().catch(() => {});
    } catch { /* The edge or DNS is still coming up. */ }
    await delay(5000);
  }
  if (!stopping) {
    console.error('Public health check did not succeed. Restarting tunnel.');
    connector.kill('SIGTERM');
  }
}

createInterface({ input: connector.stderr }).on('line', (line) => {
  if (!publicHost) {
    const match = /https:\/\/([a-z0-9-]+\.trycloudflare\.com)(?![\w.-])/.exec(line);
    if (match) { publicHost = match[1]; void publishWhenReachable(publicHost); }
  }
  console.error(line);
});
function finish() { proxy.closeAllConnections(); proxy.close(); process.exit(stopping ? 0 : 1); }
connector.once('exit', finish);
connector.once('error', finish);
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => {
  stopping = true;
  connector.kill('SIGTERM');
});
