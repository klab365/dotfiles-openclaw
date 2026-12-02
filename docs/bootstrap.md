# mise und Chezmoi

## Zuständigkeiten

mise muss einmalig außerhalb dieses Repositories installiert werden, z. B. mit dem System-Paketmanager oder dem [offiziellen Installer](https://mise.jdx.dev/installing-mise.html). Danach gilt:

1. `mise.toml` und `mise.lock` beschreiben die Projektwerkzeuge. `chezmoi` ist dabei ein ganz normales, gepinntes mise-Tool.
2. `mise install --locked python node chezmoi` installiert genau diese Werkzeuge aus der Lockfile.
3. `mise run dotfiles-diff` zeigt die geplanten Home-Verzeichnis-Änderungen.
4. `mise run dotfiles-apply` führt `chezmoi apply` mit dem lokalen Repository als Source aus.

Es gibt bewusst kein Shell-Bootstrap-Script. Das Repository installiert mise nicht selbst: mise kann erst dann Tools installieren, wenn die mise-Binärdatei bereits vorhanden ist.

## Chezmoi-Targets

`.chezmoiroot` setzt `home/` als Chezmoi-Source-Unterverzeichnis. Damit werden Projektdateien im Repository-Root nicht ins Home-Verzeichnis kopiert.

| Source im Repository | Ziel |
| --- | --- |
| `home/dot_config/mise/config.toml` | `~/.config/mise/config.toml` |
| `home/dot_config/mise/activate.bash` | Bash-Aktivierung für mise |
| `home/dot_config/mise/activate.zsh` | Zsh-Aktivierung für mise |
| `home/dot_config/mise/activate.fish` | Fish-Aktivierung für mise |
| `home/dot_config/fish/conf.d/mise.fish` | Lädt die Fish-Aktivierung |
| `home/modify_dot_bashrc` | Idempotenter mise-Aktivierungsblock in `~/.bashrc` |
| `home/modify_dot_zshrc` | Idempotenter mise-Aktivierungsblock in `~/.zshrc` |
| `home/private_dot_openclaw/private_openclaw.json` | `~/.openclaw/openclaw.json` (privat) |
| `home/private_dot_openclaw/workspace/` | `~/.openclaw/workspace/` (privates Verzeichnis) |
| `home/dot_local/bin/executable_openclaw-health` | `~/.local/bin/openclaw-health` |

Die Docker-Smoke-Instanz führt beim Containerstart `mise install --locked` und danach `chezmoi apply` gegen dieselbe Source aus. Sie bekommt keinen vorab per Dockerfile hineinkopierten OpenClaw-Zielzustand; Chezmoi rendert Config und Workspaces im Container.

## Bestehende Maschinen

Vor dem ersten Apply die Änderungen anzeigen lassen:

```sh
mise run dotfiles-diff
```

Danach gezielt anwenden:

```sh
mise run dotfiles-apply
```

`chezmoi apply` wird ohne `--force` ausgeführt. Vorhandene abweichende Dateien werden daher nicht stillschweigend überschrieben. OpenClaw-Runtime-Daten wie SQLite-Dateien, Auth-Profile und Sessions liegen zwar unter `~/.openclaw`, sind aber keine Chezmoi-Targets.

## Skills-CLI

Die Skills-CLI ist eine optionale npm-Abhängigkeit, getrennt von `mise install`:

```sh
mise run skills-install
```

Sie wird nur benötigt, wenn Skills gesucht oder aktualisiert werden sollen. Weitere Informationen stehen in [`skills/README.md`](../skills/README.md).
