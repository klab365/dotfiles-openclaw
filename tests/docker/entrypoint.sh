#!/usr/bin/env sh
set -eu

cd /opt/dotfiles
mise -y trust /opt/dotfiles/mise.toml
mise install --locked python node chezmoi
mise exec -- chezmoi --source /opt/dotfiles --destination /home/node apply

cd /app
exec node dist/index.js gateway --bind lan --port 18789 --auth token
