#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

# Only an explicit local .env may enable cloud calls; ignore inherited shell secrets.
unset OLLAMA_API_KEY OPENCLAW_GATEWAY_TOKEN
env_file=.env.example
if [[ -f .env ]]; then
  env_file=.env
fi
compose=(docker compose --env-file "$env_file" --project-name openclaw-smoke --file tests/docker/compose.e2e.yml)

# Replace any prior disposable instance; the new container provisions its own home.
"${compose[@]}" down --volumes --remove-orphans >/dev/null 2>&1 || true
if ! "${compose[@]}" up --detach --build --wait openclaw; then
  "${compose[@]}" logs --tail=100 openclaw || true
  "${compose[@]}" down --volumes --remove-orphans || true
  exit 1
fi

if ! "${compose[@]}" exec --no-TTY openclaw node dist/index.js config validate; then
  "${compose[@]}" logs --tail=100 openclaw || true
  "${compose[@]}" down --volumes --remove-orphans || true
  exit 1
fi

printf '\nConfigured OpenClaw agents:\n'
"${compose[@]}" exec --no-TTY openclaw node dist/index.js agents list --json \
  | python scripts/check_agent_roster.py
printf '\nOpenClaw is ready at http://127.0.0.1:%s/\n' "${OPENCLAW_TEST_PORT:-18789}"
pairing_json=$("${compose[@]}" exec --no-TTY openclaw node dist/index.js dashboard --json)
printf '%s' "$pairing_json" | python -c 'import json, sys; print("One-time Control UI pairing URL (treat as a credential):"); print(json.load(sys.stdin)["browserUrl"])'
printf 'Stop it with: mise run smoke-test-stop\n'

if [[ "${OPENCLAW_SKIP_MODEL_SMOKE:-0}" == "1" ]]; then
  printf '\nModel request skipped by OPENCLAW_SKIP_MODEL_SMOKE=1.\n'
elif "${compose[@]}" exec --no-TTY openclaw sh -c 'test -n "$OLLAMA_API_KEY"'; then
  printf '\nOLLAMA_API_KEY found; sending one Ollama Cloud smoke request:\n'
  "${compose[@]}" exec --no-TTY openclaw \
    node dist/index.js agent \
    --agent main \
    --model ollama-cloud/minimax-m3 \
    --session-key ollama-cloud-smoke-test \
    --message "Antworte exakt mit: Ollama Cloud Smoke-Test erfolgreich. Rufe keine Werkzeuge auf." \
    --timeout 60
else
  printf '\nOLLAMA_API_KEY is empty; skipped the model request. Copy .env.example to .env and set the key to enable it.\n'
fi
