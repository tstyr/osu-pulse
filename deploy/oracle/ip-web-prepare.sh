#!/usr/bin/env bash
set -euo pipefail
[[ $(id -u) == 0 ]] || { echo 'Run with sudo.' >&2; exit 1; }
source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
backup_dir=/opt/osu-pulse/backups/ip-web-before-20261019
[[ ! -e $backup_dir ]] || { echo 'Preparation backup already exists; inspect before rerunning.' >&2; exit 1; }
install -d -m 700 "$backup_dir"
iptables-save > "$backup_dir/iptables.v4"
cp -a /etc/nginx/sites-available /etc/nginx/sites-enabled "$backup_dir/"
install -d -m 755 /var/lib/osu-pulse-acme/.well-known/acme-challenge
install -m 644 "$source_dir/ip-web-http.conf" /etc/nginx/sites-available/osu-pulse-ip
ln -s /etc/nginx/sites-available/osu-pulse-ip /etc/nginx/sites-enabled/osu-pulse-ip
nginx -t
systemctl reload nginx
# Insert before Oracle's final REJECT. Never flush existing SSH/metadata rules.
iptables -C INPUT -p tcp --dport 80 -m conntrack --ctstate NEW -m comment --comment osu-pulse-http -j ACCEPT 2>/dev/null ||
    iptables -I INPUT 4 -p tcp --dport 80 -m conntrack --ctstate NEW -m comment --comment osu-pulse-http -j ACCEPT
iptables-save > /etc/iptables/rules.v4
echo 'ACME-only HTTP prepared. No application is served without HTTPS.'
