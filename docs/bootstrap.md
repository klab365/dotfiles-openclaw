# mise und Chezmoi

## Zuständigkeiten

mise muss einmalig außerhalb dieses Repositories installiert werden, z. B. mit dem System-Paketmanager oder dem [offiziellen Installer](https://mise.jdx.dev/installing-mise.html). Danach gilt:

1. `mise.toml` beschreibt die direkt gepinnten Projektwerkzeuge. `chezmoi` und OpenClaw sind dabei ganz normale mise-Tools.
2. `mise install` installiert die Projektwerkzeuge, die für Chezmoi und den Apply-Schritt benötigt werden.
3. `mise run dotfiles-diff` zeigt die geplanten Home-Verzeichnis-Änderungen.
4. `mise run dotfiles-apply` führt `chezmoi apply` mit dem lokalen Repository als Source aus. Der Chezmoi-Post-Apply-Hook installiert anschließend das gepinnte OpenClaw via mise, richtet auf Linux/systemd den User-Service ein und startet den Gateway bei Änderungen an der Konfiguration oder am Azure-DevOps-Plugin neu.

Es gibt bewusst kein Shell-Bootstrap-Script zum Installieren von mise: mise muss als einmalige Voraussetzung bereits vorhanden sein. Das Chezmoi-Post-Apply-Script übernimmt danach auf Linux/systemd die mise-Installation und richtet den OpenClaw-User-Service ein; Änderungen an der nativen Konfiguration oder am Azure-DevOps-Plugin lösen einen Gateway-Neustart aus. Tailscale muss vor dem Apply installiert und angemeldet sein. Bei einem nicht privilegierten Benutzer erteilt das Script per `sudo` Operator-Zugriff und aktiviert systemd-Linger. Root wird nur in einem erkannten LXC-Container unterstützt; dort läuft der Dienst mit Root-Rechten innerhalb des Containers. Auf normalen Hosts ist ein nicht privilegierter Service-Benutzer erforderlich. Es wird kein Modell voreingestellt. Wähle nach dem Apply in der OpenClaw-Control-UI unter **Settings → Models** einen Anbieter, richte dessen Zugangsdaten ein und setze das gewünschte Standardmodell; es wird separat in `~/.openclaw/model.json5` gespeichert und bleibt bei späteren Applies erhalten.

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
| `home/private_dot_openclaw/private_extensions/azure-devops-pr/` | `~/.openclaw/extensions/azure-devops-pr/` (Plugin-Code, regulär von Chezmoi verwaltet) |
| `home/private_dot_openclaw/create_private_azure-devops.json5` | `~/.openclaw/azure-devops.json5` (private UI-Einstellungen, nur beim ersten Apply angelegt) |
| `home/private_dot_openclaw/create_private_model.json5` | `~/.openclaw/model.json5` (private UI-Modellauswahl, nur beim ersten Apply angelegt) |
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

## Azure-DevOps-PR-Review konfigurieren

Nach dem Apply den privaten OpenClaw-Zugang über Tailscale öffnen:

1. Unter **Plugins → Installed → Azure DevOps PR** die Organisations-URL, einen Read-PAT und optional die Reviewer-Identität konfigurieren. Der PAT braucht **Project and Team: Read** sowie **Code: Read** und Zugriff auf die gewünschten Projekte. Wenn **Reviewer identity ID** leer bleibt, braucht er außerdem **Profile: Read**, damit der Microsoft-Client die Identität ermitteln kann; bei selbst gehostetem Azure DevOps Server kannst du die Reviewer-ID manuell eintragen. Dieses Setup ist read-only: Es erstellt oder veröffentlicht keine PR-Kommentare. Ein eventuell noch gespeicherter **Legacy write PAT** wird ignoriert und kann entfernt werden.
2. Im Main-Chat einmal um einen **Azure DevOps connection test** bitten. `main` verwendet dafür nur `azure_devops_test_connection`; die Antwort zeigt erkannte Identität und Anzahl sichtbarer Projekte und liest oder verändert keine PRs.
3. Für einen einzelnen PR im Main-Chat einen read-only Review mit dem Azure-DevOps-PR-Link anfordern. `main` delegiert ihn an `pr-reviewer`; der Reviewer liest alle Diff-Seiten bis `hasMore` false ist. Kommentare oder PR-Änderungen werden nicht erstellt.
4. **Notify about existing assigned PRs on first poll** ist standardmäßig aus: der erste Poll setzt nur den Ausgangsstand. Anschließend werden neue oder materiell geänderte PRs gemeldet.
5. Unter **Automations** einen wiederkehrenden Agent-Turn für `main` anlegen, z. B. alle fünf Minuten. Im Main-Chat ausführen und als Nachricht `Use the azure-devops-pr-monitor skill to check assigned Azure DevOps PRs, review changed PRs, and report only new results.` eintragen. Das Ergebnis erscheint in der Control-UI. Den Job kannst du dort pausieren oder löschen.
6. Automations-Ausgaben enthalten eine Zusammenfassung und vollständige Review-Befunde im Main-Chat. Kommentare werden in dieser Version nicht erstellt oder veröffentlicht.

OpenClaw schreibt seine Plugin-Einstellungen über den `$include` in `~/.openclaw/azure-devops.json5` und die Modellauswahl über einen separaten `$include` in `~/.openclaw/model.json5`. Beide privaten Chezmoi-`create_`-Dateien werden nur beim ersten Apply angelegt und danach von OpenClaw verwaltet; spätere Applies überschreiben ihre UI-Werte nicht. PATs trotzdem niemals mit `chezmoi add` in die Repository-Source übernehmen.

Das Azure-Plugin hat absichtlich ein eigenes `package.json` und Lockfile: OpenClaw lädt es aus `~/.openclaw/extensions/azure-devops-pr`, und Node muss seine Laufzeitabhängigkeiten von dort auflösen können. Der Chezmoi-Hook führt dort `npm ci` mit gesperrten Versionen und ohne Install-Scripts aus. Das Root-`package.json` bleibt für die Repository-Tools wie die optionale Skills-CLI.

## Skills-CLI

Die Skills-CLI ist eine optionale npm-Abhängigkeit, getrennt von `mise install`:

```sh
mise run skills-install
```

Sie wird nur benötigt, wenn Skills gesucht oder aktualisiert werden sollen. Weitere Informationen stehen in [`skills/README.md`](../skills/README.md).
