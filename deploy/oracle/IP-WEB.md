# Domain-free Oracle Web access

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
