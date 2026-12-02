#!/usr/bin/env bash
# Run as root on the VDS. Never paste the credential into ChatGPT.
set -euo pipefail
umask 077
[[ "$EUID" -eq 0 ]] || { echo "Run using sudo."; exit 1; }
[[ -f /opt/foundry-mcp/satoshi_publisher.py ]] || { echo "Install the publisher first."; exit 1; }
[[ -t 0 ]] || { echo "An interactive SSH terminal is required."; exit 1; }
D=/etc/foundry-mcp
F="$D/satoshi-github.token"
DROP=/etc/systemd/system/foundry-mcp.service.d/70-satoshi-github.conf
[[ ! -e "$F" && ! -e "$DROP" ]] || { echo "Credential or drop-in already exists. Inspect it locally before rotation."; exit 1; }
read -r -s -p "Fine-grained GitHub token (input hidden): " TOKEN
echo
[[ "$TOKEN" == github_pat_* && "${#TOKEN}" -gt 30 ]] || { unset TOKEN; echo "Expected a fine-grained GitHub PAT."; exit 1; }
install -d -o root -g root -m 0700 "$D"
printf '%s\n' "$TOKEN" > "$F"
chmod 0600 "$F"
unset TOKEN
install -d -o root -g root -m 0755 "$(dirname "$DROP")"
printf '[Service]\nLoadCredential=satoshi-github.token:%s\n' "$F" > "$DROP"
chmod 0644 "$DROP"
systemctl daemon-reload
if ! systemctl restart foundry-mcp || ! systemctl is-active --quiet foundry-mcp; then
  rm -f "$DROP" "$F"
  systemctl daemon-reload
  systemctl restart foundry-mcp || true
  echo "Credential configuration rolled back."
  exit 1
fi
echo "Credential configured; use publisher_status. Do not print or share the token."
