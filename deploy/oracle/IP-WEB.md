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

An ephemeral OCI IP is not guaranteed to survive VM deletion/recreation or
reassignment. A changed IP requires firewall/config/certificate updates; this
setup does not silently allocate paid or new OCI resources.

Rollback: restore only the Nginx files changed here and remove only the two
commented `osu-pulse-http` / `osu-pulse-https` INPUT rules, then save the rules.
Do not restore a whole old firewall over subsequent unrelated security changes.
Re-enable the old tunnel only if its public DNS is verified working.
