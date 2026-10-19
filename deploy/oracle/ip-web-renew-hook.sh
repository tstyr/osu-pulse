#!/usr/bin/env bash
set -euo pipefail
# A renewal may include other certificates in the future; reload only for ours.
[[ ${RENEWED_LINEAGE:-} == /etc/letsencrypt/live/osu-pulse-ip ]] || exit 0
/usr/sbin/nginx -t
/usr/bin/systemctl reload nginx
