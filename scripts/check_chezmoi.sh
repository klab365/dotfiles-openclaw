#!/usr/bin/env bash
set -euo pipefail

export DOTFILES_SKIP_OPENCLAW_SERVICE=1
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
temp_dir="$(mktemp -d)"
trap 'rm -rf "$temp_dir"' EXIT

mkdir -p "$temp_dir/home"
printf 'existing bash config\n' > "$temp_dir/home/.bashrc"
printf 'existing zsh config\n' > "$temp_dir/home/.zshrc"
chezmoi \
  --source "$repo_root" \
  --destination "$temp_dir/home" \
  --persistent-state "$temp_dir/state.boltdb" \
  apply

test -f "$temp_dir/home/.config/mise/config.toml"
test -f "$temp_dir/home/.config/mise/activate.bash"
test -f "$temp_dir/home/.config/mise/activate.zsh"
test -f "$temp_dir/home/.config/mise/activate.fish"
test -f "$temp_dir/home/.openclaw/openclaw.json"
test -f "$temp_dir/home/.openclaw/azure-devops.json5"
test -f "$temp_dir/home/.openclaw/model.json5"
test -f "$temp_dir/home/.openclaw/workspace/main/skills/azure-devops-pr-monitor/SKILL.md"
test -f "$temp_dir/home/.openclaw/workspace/pr-reviewer/skills/azure-devops-pr-review/SKILL.md"
test -f "$temp_dir/home/.openclaw/extensions/azure-devops-pr/index.js"
test -f "$temp_dir/home/.openclaw/extensions/azure-devops-pr/openclaw.plugin.json"
test -f "$temp_dir/home/.openclaw/extensions/azure-devops-pr/package-lock.json"
test ! -e "$temp_dir/home/.openclaw/extensions/azure-devops-pr/node_modules"
test "$(grep -Fc '"azure_devops_get_pr_diff"' "$temp_dir/home/.openclaw/openclaw.json")" -eq 1
! grep -Fq 'delegateToolsTo:' "$temp_dir/home/.openclaw/openclaw.json"
grep -Fq 'agentToAgent: { send: ["pr-reviewer"] }' "$temp_dir/home/.openclaw/openclaw.json"
grep -Fq '"sessions_send"' "$temp_dir/home/.openclaw/openclaw.json"
grep -Fq 'alsoAllow: ["read", "azure_devops_get_pr_diff"]' "$temp_dir/home/.openclaw/openclaw.json"
grep -Fq 'timeoutSeconds: 1800' "$temp_dir/home/.openclaw/workspace/main/AGENTS.md"
grep -Fq 'timeoutSeconds: 1800' "$temp_dir/home/.openclaw/workspace/main/skills/azure-devops-pr-monitor/SKILL.md"
if grep -Fq 'model: { primary:' "$temp_dir/home/.openclaw/openclaw.json"; then
  echo "OpenClaw dotfiles must not define a default model." >&2
  exit 1
fi
grep -Fq -- '--model ollama-cloud/minimax-m3' "$repo_root/scripts/start_smoke.sh"
for agent in main pr-reviewer; do
  workspace="$temp_dir/home/.openclaw/workspace/$agent"
  for file in AGENTS.md IDENTITY.md SOUL.md USER.md BOOTSTRAP.md; do
    test -f "$workspace/$file"
  done
  grep -Fq 'Führe kein Erststart-Interview' "$workspace/BOOTSTRAP.md"
done
test -x "$temp_dir/home/.local/bin/openclaw-health"
printf '\n// local OpenClaw UI setting\n' >> "$temp_dir/home/.openclaw/azure-devops.json5"
printf '\n// local model selection\n' >> "$temp_dir/home/.openclaw/model.json5"
test -f "$temp_dir/home/.config/fish/conf.d/mise.fish"
grep -Fxq 'existing bash config' "$temp_dir/home/.bashrc"
grep -Fxq 'existing zsh config' "$temp_dir/home/.zshrc"
grep -Fq 'activate.bash' "$temp_dir/home/.bashrc"
grep -Fq 'activate.zsh' "$temp_dir/home/.zshrc"
bash -n \
  "$temp_dir/home/.bashrc" \
  "$temp_dir/home/.zshrc" \
  "$temp_dir/home/.config/mise/activate.bash" \
  "$temp_dir/home/.config/mise/activate.zsh"
test "$(grep -Fc '# >>> dotfiles-openclaw: mise activation >>>' "$temp_dir/home/.bashrc")" -eq 1
test "$(grep -Fc '# >>> dotfiles-openclaw: mise activation >>>' "$temp_dir/home/.zshrc")" -eq 1

chezmoi \
  --source "$repo_root" \
  --destination "$temp_dir/home" \
  --persistent-state "$temp_dir/state.boltdb" \
  apply

test "$(grep -Fc '# >>> dotfiles-openclaw: mise activation >>>' "$temp_dir/home/.bashrc")" -eq 1
test "$(grep -Fc '# >>> dotfiles-openclaw: mise activation >>>' "$temp_dir/home/.zshrc")" -eq 1
grep -Fq '// local OpenClaw UI setting' "$temp_dir/home/.openclaw/azure-devops.json5"
grep -Fq '// local model selection' "$temp_dir/home/.openclaw/model.json5"

printf 'Chezmoi targets render and apply idempotently; UI-owned settings persist.\n'
