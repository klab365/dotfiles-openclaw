# mise und Chezmoi

## Zuständigkeiten

mise muss einmalig außerhalb dieses Repositories installiert werden, z. B. mit dem System-Paketmanager oder dem [offiziellen Installer](https://mise.jdx.dev/installing-mise.html). Danach gilt:

1. `mise.toml` beschreibt die direkt gepinnten Projektwerkzeuge. `chezmoi` und OpenClaw sind dabei ganz normale mise-Tools.
2. `mise install` installiert die Projektwerkzeuge, die für Chezmoi und den Apply-Schritt benötigt werden.
3. `mise run dotfiles-diff` zeigt die geplanten Home-Verzeichnis-Änderungen.
4. `mise run dotfiles-apply` führt `chezmoi apply` mit dem lokalen Repository als Source aus. Der Chezmoi-Post-Apply-Hook installiert anschließend das gepinnte OpenClaw via mise und richtet auf Linux/systemd den User-Service ein.

Es gibt bewusst kein Shell-Bootstrap-Script zum Installieren von mise: mise muss als einmalige Voraussetzung bereits vorhanden sein. Das Chezmoi-Post-Apply-Script übernimmt danach auf Linux/systemd die mise-Installation und richtet den OpenClaw-User-Service ein. Tailscale muss vor dem Apply installiert und angemeldet sein. Bei einem nicht privilegierten Benutzer erteilt das Script per `sudo` Operator-Zugriff und aktiviert systemd-Linger. Root wird nur in einem erkannten LXC-Container unterstützt; dort läuft der Dienst mit Root-Rechten innerhalb des Containers. Auf normalen Hosts ist ein nicht privilegierter Service-Benutzer erforderlich. Es wird kein Modell vorgegeben. Wähle nach dem Apply in der OpenClaw-Control-UI unter **Settings → Models** einen Anbieter, richte dessen Zugangsdaten ein und setze das gewünschte Standardmodell.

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

Die Docker-Smoke-Instanz führt beim Containerstart `mise install` für die Projektwerkzeuge und danach `chezmoi apply` gegen dieselbe Source aus. Der Chezmoi-Hook zum Einrichten des Systemd-User-Service ist im Container explizit deaktiviert; dort startet OpenClaw im Vordergrund. Chezmoi rendert Config und Workspaces im Container.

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
