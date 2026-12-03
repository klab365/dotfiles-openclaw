#!/usr/bin/env sh
set -eu

cd /opt/dotfiles
mise -y trust /opt/dotfiles/mise.toml
mise install
# The container runs OpenClaw in the foreground, not as a systemd user service.
export DOTFILES_SKIP_OPENCLAW_SERVICE=1
mise exec -- chezmoi --source /opt/dotfiles --destination /home/node apply
mise exec -- npm --prefix /home/node/.openclaw/extensions/azure-devops-pr ci --omit=dev --ignore-scripts --no-audit --no-fund

cd /app
exec node dist/index.js gateway --bind lan --port 18789 --auth token --tailscale off
