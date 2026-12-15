# Domain-free Oracle Web access

## Public access moved to Xubuntu — 2026-12-15

The current public entry point is managed by `osu-pulse-xubuntu-public.service`
on `Vostro-270s`. It starts Cloudflare Quick Tunnel against a loopback reverse
proxy at port 13002, which forwards to Next.js at port 3000. The proxy takes
the client IP from Cloudflare and replaces the inbound forwarding headers.
The service updates `/opt/osu-pulse/app/work/public-web-url.txt` after verifying
HTTPS and DB connectivity. The Bot reads that file when generating new links.
The hostname may change on tunnel restart. The current URL can be read with
`cat /opt/osu-pulse/app/work/public-web-url.txt` over the existing LAN SSH
connection. See the [Cloudflare Quick Tunnel limitations](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/#limitations).

The Oracle web reverse link was stopped and disabled after checking admin
login, unauthenticated 401 and authenticated osu!/mania statistics for 56
players through Cloudflare. The former Oracle upstream had no listener after
the cutover. The new public health check and the Windows private media link
still passed. The Oracle HTTPS steps below are historical.

## Xubuntu cutover — 2026-12-15

Bot, Next.js and PostgreSQL now run on `Vostro-270s` (`192.168.11.26`) under
`/opt/osu-pulse`. The existing `https://161.33.169.72` endpoint terminates TLS
at Oracle and forwards to Xubuntu over the persistent
`osu-pulse-xubuntu-web-link.service`. Its Oracle listener is `127.0.0.1:13001`.
Oracle Bot, Node Web and backup timer are disabled. Nginx and certificate
renewal still serve the public endpoint. The Windows private URL
`http://localhost:13000` now reaches the Xubuntu app over the PC companion.

- Final restore on PostgreSQL 18 matched the Oracle PostgreSQL 17 snapshot:
  56 accounts, 162,171 scores, 19,357 daily snapshots and 214,705 profile
  snapshots. The Oracle snapshot and original DB were retained.
- PostgreSQL listens on loopback port 5433. Windows still provides media via the
  existing loopback-only 2333, 2335 and 8765 forwards, using a separate key and
  pinned Xubuntu host key. The Xubuntu login key is separate from the service
  keys. The Xubuntu backup timer completed its initial backup. USB was not
  available to Windows during verification.
- Production checks included normal HTTPS login, 401 with no session, and
  authenticated osu! and mania statistics for 56 players. Discord and Lavalink
  connected, a score notification was delivered, and the renderer and four
  local audio tracks were reachable. No test render or playback was submitted.
- The Web service memory limit was raised for Xubuntu after the previous VM
  limit caused a timeout. The cold osu! statistics request completed in about
  31 seconds after tuning.

An Oracle rollback after Xubuntu has accepted writes requires reconciling or
restoring a fresh Xubuntu backup into Oracle first. Starting the old services
against their retained database would create divergent state. The Oracle Nginx
upstream backup is in its private migration staging directory.

The owner approved exposing **Web only** on 80/443 on 2026-10-19. This does not
authorize public PostgreSQL, Next.js port 3000, Lavalink, renderer or PC RPC.
The existing admin login and secure cookies must remain enabled.

1. Install the official `certbot` snap, version 5.4 or newer.
2. Upload these `ip-web-*` files to a private staging directory. Run
   `sudo bash ip-web-prepare.sh`. This preserves firewall/config backups and
   serves only ACME challenges over HTTP, not the login form or application.
3. In OCI, add **stateful TCP ingress** from `0.0.0.0/0`, source ports All,
   destination ports **80 and 443 only**, to this VM's security controls.
   Preserve the current restricted SSH rule. Do not change egress or DB rules.
4. Check an ACME probe from outside Oracle. After the owner has accepted the
   Let's Encrypt subscriber agreement, test issuance using `--staging`:

   ```sh
   sudo /snap/bin/certbot certonly --staging --non-interactive --agree-tos \
     --register-unsafely-without-email --preferred-profile shortlived \
     --webroot --webroot-path /var/lib/osu-pulse-acme \
     --ip-address 161.33.169.72 --cert-name osu-pulse-ip-staging
   ```

5. Issue again **without `--staging`**, using `--cert-name osu-pulse-ip`.
   Do not install a staging or self-signed certificate in the browser-facing site.
6. Install `ip-web-renew-hook.sh` as root-owned executable
   `/etc/letsencrypt/renewal-hooks/deploy/osu-pulse-nginx`. Verify the snap renewal
   timer is enabled. Run `certbot renew --cert-name osu-pulse-ip --dry-run
   --run-deploy-hooks`. IP certificates last only six days; renewal is required.
7. Run `sudo bash ip-web-activate.sh`. Verify public TLS normally (never `-k`),
   HTTP redirect, unauthenticated API 401, admin login and real player statistics.
8. Only after successful public checks, disable `osu-pulse-public-web.service`
   and atomically update the existing private `work/public-web-url.txt` to
   `https://161.33.169.72`. The existing Web/Bot URL resolver reads it dynamically;
   no Bot restart or secret/config rewrite is necessary. Keep the PC's private
   loopback admin URL unchanged. Preserve old URL in the private backup.
   `ip-web-publish.mjs`, run as the app user, performs the health-gated atomic
   file update. Stop the old tunnel first: its exit handler removes that file.

## Activation record — 2026-10-19

- The owner approved the two Web ingress rules and Let's Encrypt agreement.
- OCI stateful ingress now includes TCP 80 and 443 from `0.0.0.0/0`; the
  original owner-IP-only SSH and ICMP/egress rules are unchanged.
- Certbot 5.8.0 was installed from the verified Certbot Project snap. Its
  renewal timer is enabled. Staging issuance succeeded before production.
- Trusted production issuance and the renewal dry-run (including the Nginx
  deployment hook) succeeded. The certificate chain and IP SAN were checked
  against the OS CA store. Nginx accepts TLS 1.2/1.3 only. The staging renewal
  config was moved into the private migration backup, so the production timer
  does not keep renewing a disposable test certificate.
- External checks without certificate bypass: HTTPS login 200, health API
  reports connected DB, HTTP redirects with 308, unauthenticated statistics
  returns 401. The browser logged in normally and rendered the real 43-player
  osu! comparison graph over HTTPS. No session/authentication bypass was used.
- The old Quick Tunnel was stopped/disabled only after public UI verification.
  The private runtime URL file now contains `https://161.33.169.72`, mode 0600,
  owned by the app user. Web/Gateway were not restarted, and the DB/renderer/
  Lavalink/RPC listeners remain loopback-only. Existing PC private URLs remain
  unchanged. Old tunnel URL and network/config backups are retained privately.

An ephemeral OCI IP is not guaranteed to survive VM deletion/recreation or
reassignment. A changed IP requires firewall/config/certificate updates; this
setup does not silently allocate paid or new OCI resources.

Rollback: restore only the Nginx files changed here and remove only the two
commented `osu-pulse-http` / `osu-pulse-https` INPUT rules, then save the rules.
Do not restore a whole old firewall over subsequent unrelated security changes.
Re-enable the old tunnel only if its public DNS is verified working.
