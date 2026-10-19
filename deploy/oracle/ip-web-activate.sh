#!/usr/bin/env bash
set -euo pipefail
[[ $(id -u) == 0 ]] || { echo 'Run with sudo.' >&2; exit 1; }
source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
certificate=/etc/letsencrypt/live/osu-pulse-ip/fullchain.pem
[[ -r $certificate ]] || { echo 'Issue the trusted IP certificate first.' >&2; exit 1; }
certificate_dir=$(dirname -- "$certificate")
openssl verify -CApath /etc/ssl/certs -untrusted "$certificate_dir/chain.pem" "$certificate_dir/cert.pem"
openssl x509 -in "$certificate" -checkend 86400 -noout
openssl x509 -in "$certificate" -checkip 161.33.169.72 -noout
old_config=$(mktemp /etc/nginx/sites-available/osu-pulse-ip.previous.XXXXXX)
cp /etc/nginx/sites-available/osu-pulse-ip "$old_config"
install -m 644 "$source_dir/ip-web-https.conf" /etc/nginx/sites-available/osu-pulse-ip
if ! nginx -t; then
    cp "$old_config" /etc/nginx/sites-available/osu-pulse-ip
    echo "Previous configuration restored; backup: $old_config" >&2
    exit 1
fi
systemctl reload nginx
iptables -C INPUT -p tcp --dport 443 -m conntrack --ctstate NEW -m comment --comment osu-pulse-https -j ACCEPT 2>/dev/null ||
    iptables -I INPUT 4 -p tcp --dport 443 -m conntrack --ctstate NEW -m comment --comment osu-pulse-https -j ACCEPT
iptables-save > /etc/iptables/rules.v4
echo "HTTPS proxy enabled. Previous configuration: $old_config"
echo 'Verify public TLS, login and statistics before changing the published URL.'
