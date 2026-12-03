#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

# Keep the ephemeral E2E Gateway separate from the manual smoke-test instance.
export OPENCLAW_TEST_PORT="${OPENCLAW_TEST_PORT:-18889}"
unset OLLAMA_API_KEY OPENCLAW_GATEWAY_TOKEN
export NO_PROXY="${NO_PROXY:+${NO_PROXY},}127.0.0.1,localhost"
export no_proxy="$NO_PROXY"

python_bin="$repo_root/.venv/bin/python"
compose=(docker compose --env-file .env.example --project-name openclaw-e2e --file tests/docker/compose.e2e.yml)
cleanup() {
  "${compose[@]}" down --volumes --remove-orphans
}
trap cleanup EXIT

"$python_bin" -m playwright install chromium
"${compose[@]}" up --detach --build --wait openclaw
"${compose[@]}" exec --no-TTY openclaw node dist/index.js config validate
"${compose[@]}" exec --no-TTY openclaw node dist/index.js plugins inspect azure-devops-pr --runtime --json \
  | "$python_bin" scripts/check_azure_devops_plugin.py
"${compose[@]}" exec --no-TTY openclaw node dist/index.js config set \
  plugins.entries.azure-devops-pr.config.organizationUrl \
  '"https://dev.azure.com/e2e-example"' \
  --strict-json
"${compose[@]}" exec --no-TTY openclaw sh -c \
  'grep -Fq "https://dev.azure.com/e2e-example" /home/node/.openclaw/azure-devops.json5 && test "$(stat -c %a /home/node/.openclaw/azure-devops.json5)" = 600'
"${compose[@]}" exec --no-TTY openclaw node dist/index.js config set \
  agents.defaults.model.primary '"ollama-cloud/minimax-m3"' --strict-json
"${compose[@]}" exec --no-TTY openclaw sh -c \
  'grep -Fq "ollama-cloud/minimax-m3" /home/node/.openclaw/model.json5 && test "$(stat -c %a /home/node/.openclaw/model.json5)" = 600'
"${compose[@]}" exec --no-TTY openclaw node dist/index.js config validate
"${compose[@]}" exec --no-TTY openclaw node dist/index.js agents list --json \
  | "$python_bin" scripts/check_agent_roster.py

OPENCLAW_BASE_URL="http://127.0.0.1:${OPENCLAW_TEST_PORT}" \
  "$python_bin" -m pytest -q tests/integration
