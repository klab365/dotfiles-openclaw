#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"
unset OLLAMA_API_KEY OPENCLAW_GATEWAY_TOKEN
if [[ -f .env ]]; then
  env_file=.env
else
  env_file=.env.example
fi

docker compose \
  --env-file "$env_file" \
  --project-name openclaw-smoke \
  --file tests/docker/compose.e2e.yml \
  down --volumes --remove-orphans
