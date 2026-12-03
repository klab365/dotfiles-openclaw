# OpenClaw Chief of Staff

Dotfiles- und Konfigurations-Repository für OpenClaw. **Chezmoi verwaltet alle Dateien im Home-Verzeichnis**; mise stellt die Projektwerkzeuge bereit und orchestriert Setup und Tests. Die Dokumentation liegt unter [`docs/`](docs/README.md), das Agentenmanifest unter [`agents/manifest.json`](agents/manifest.json).

## Setup: mise und Chezmoi

mise selbst ist die einzige einmalige Voraussetzung und wird außerhalb dieses Repositories installiert – etwa über den System-Paketmanager oder den [offiziellen Installer](https://mise.jdx.dev/installing-mise.html). Es gibt absichtlich kein `bootstrap.sh`.

Nach dem Klonen des Repositories:

```sh
mise trust
mise install
mise run dotfiles-diff
mise run dotfiles-apply
```

`mise install` installiert die in `mise.toml` konfigurierten Projektwerkzeuge. Beim `dotfiles-apply` führt der Chezmoi-Hook denselben Installationsschritt erneut aus und registriert anschließend den OpenClaw-Dienst. Chezmoi verwendet den lokalen Repository-Checkout als Source. `.chezmoiroot` begrenzt die verwalteten Home-Dateien auf `home/`; Projektcode und Docker-Konfiguration werden nicht ins Home-Verzeichnis kopiert. Bei Datei-Konflikten wird kein Chezmoi-`--force` verwendet.

Die Dotfiles setzen absichtlich kein Standardmodell. Wähle nach dem Apply in der OpenClaw-Control-UI unter **Settings → Models** einen Anbieter, richte dessen Zugangsdaten ein und setze das gewünschte Standardmodell, bevor du Agenten verwendest. Die UI-Auswahl wird in `~/.openclaw/model.json5` gespeichert und bleibt bei späteren Applies erhalten.

Optional: Für die Skills-CLI zusätzlich `mise run skills-install` ausführen; sie ist nicht für Dotfiles oder den OpenClaw-Smoke-Test erforderlich.

Die beiden Agenten-Workspaces (`main` und `pr-reviewer`) enthalten verwaltete `AGENTS.md`, `IDENTITY.md`, `SOUL.md`, `USER.md` und `BOOTSTRAP.md` mit rollenbezogenen Anweisungen. Die `BOOTSTRAP.md` kennzeichnet jeden Workspace als eingerichtet und verhindert das Erststart-Interview nach Name, Vibe und Emoji. Unbekannte persönliche Angaben werden nicht angenommen. Alle Rollen besitzen außerdem einen Namen und ein Emoji in der OpenClaw-Konfiguration.

Chezmoi verwaltet derzeit:

- `~/.config/mise/config.toml` und Bash/Zsh/Fish-Integration – mise-Defaults und Shell-Aktivierung
- `~/.openclaw/openclaw.json` und `~/.openclaw/workspace/` – OpenClaw-Konfiguration und Rollen-Anweisungen
- `~/.openclaw/extensions/azure-devops-pr/` – vom Repo verwalteter Azure-DevOps-Plugin-Code
- `~/.openclaw/azure-devops.json5` – einmalig angelegte, danach UI-verwaltete Azure-Einstellungen
- `~/.openclaw/model.json5` – einmalig angelegte, danach UI-verwaltete Modellauswahl
- `~/.local/bin/openclaw-health` – kleiner verwalteter Health-Check

OpenClaw-Datenbanken, Sessions, Auth-Profile und Secrets bleiben Runtime-Daten und werden nicht von Chezmoi versioniert. Auf dem Host bleibt der Gateway an Loopback gebunden; OpenClaw verwaltet Tailscale Serve für den privaten HTTPS-Zugang im Tailnet. Docker schaltet Serve explizit ab und verwendet Token-Auth; der Test-Port wird nur an `127.0.0.1` veröffentlicht.

Ein Chezmoi-Post-Apply-Script führt bei Änderungen an der OpenClaw-Konfiguration, `mise.toml` oder dem Azure-DevOps-Plugin `mise install` aus und registriert/aktualisiert anschließend OpenClaws systemd-User-Service. Auf normalen Linux-Hosts Chezmoi als dedizierten, nicht privilegierten Benutzer mit funktionierendem `sudo` ausführen. Root wird nur in einem erkannten LXC-Container unterstützt; der Gateway läuft dann mit Root-Rechten innerhalb des Containers. Tailscale muss bereits installiert, angemeldet und erreichbar sein. Das Script richtet für nicht privilegierte Benutzer mit `sudo` den Tailscale-Operator ein; für beide Betriebsarten aktiviert es systemd-Linger, damit der Dienst nach Abmeldung und Neustart weiterläuft. Im Docker-Smoke-Test ist dieser Host-Service-Schritt ausdrücklich deaktiviert.

### Tailscale Serve auf dem Host

Die Host-Konfiguration verwendet `gateway.tailscale.mode: "serve"` und Token-Auth. Mit `gateway.auth.allowTailscale: true` kann die Control-UI WebSocket-Authentifizierung die von Tailscale verifizierte Identität verwenden. Das setzt voraus, dass der Host und die zugelassenen Tailnet-Mitglieder vertrauenswürdig sind. Direkte lokale/API-Clients können weiterhin `OPENCLAW_GATEWAY_TOKEN` benötigen; diesen Token nur als Laufzeit-Secret bereitstellen, niemals in Git.

Für den VPS/LXC müssen Tailscale installiert und am Tailnet angemeldet, MagicDNS und HTTPS-Zertifikate im Tailscale-Adminbereich aktiviert sowie der Zugriff der gewünschten Clients auf TCP `443` durch die Tailnet-Policy erlaubt sein. Im LXC muss Tailscale außerdem die erforderlichen Netzwerkfunktionen nutzen können. OpenClaw veröffentlicht den Gateway-Port `18789` nicht direkt im LAN oder Internet. Nach dem Start lässt sich die Route mit `tailscale serve status` prüfen.

### Azure-DevOps-PR-Review

Das lokale Plugin `azure-devops-pr` kann alle für die konfigurierte Azure-Identität sichtbaren Projekte nach zugewiesenen PRs durchsuchen und vollständige, paginierte Diffs lesend bereitstellen. Es erstellt oder veröffentlicht keine PR-Kommentare. Nach `chezmoi apply` die Organisations-URL und den Read-PAT unter **Plugins → Installed → Azure DevOps PR** konfigurieren. Danach unter **Automations** einen wiederkehrenden Agent-Turn für `main` anlegen; Details und ein Beispiel stehen in [`docs/bootstrap.md`](docs/bootstrap.md). Die UI-Einstellungen liegen in einer privaten, create-only Laufzeitdatei und bleiben bei späteren Applies erhalten. PATs dürfen nie mit `chezmoi add` in Git übernommen werden.

## OpenClaw ausprobieren

```sh
mise run smoke-test
```

Der OpenClaw-Container führt beim Start `mise install` aus und lässt danach Chezmoi die Dotfiles aus dem ins Image kopierten Repository-Source anwenden. OpenClaw selbst kommt dort aus dem gepinnten Basis-Image; der Chezmoi-Hook für den Host-Systemd-Service ist deaktiviert. So werden die beiden Rollen aus `agents/manifest.json` tatsächlich im Container eingerichtet. Die Task validiert die native Konfiguration, prüft das Agenten-Roster und gibt eine kurzlebige Control-UI-Pairing-URL aus. Öffne sie lokal innerhalb von zehn Minuten; behandle sie wie ein Zugangstoken. Die Instanz läuft auf `http://127.0.0.1:18789/`.

Für einen echten Ollama-Cloud-Aufruf die lokale, ignorierte Env-Datei anlegen, den eigenen API-Key eintragen und dann denselben Smoke-Test starten:

```sh
cp .env.example .env
# OLLAMA_API_KEY=... in .env setzen
mise run smoke-test
```

Wenn ein Key vorhanden ist, sendet die Task ausschließlich für diesen Smoke-Test eine Anfrage mit explizitem Override an `ollama-cloud/minimax-m3`; das Modell wird nicht als OpenClaw-Standard gesetzt. Ohne Key wird der Modellaufruf übersprungen. Für einen reinen UI-/Roster-Start trotz vorhandenem Key: `OPENCLAW_SKIP_MODEL_SMOKE=1 mise run smoke-test`. Der Aufruf verbraucht Ollama-Cloud-Kontingent. `.env` wird nicht eingecheckt. Die PR-/Playwright-Tests verwenden ausschließlich `.env.example` ohne API-Key.

```sh
mise run smoke-test-stop
```

Für die automatisierten PR-Checks:

```sh
mise run validate
mise run test
mise run e2e
```

Ohne lokalen API-Key hat die Testinstanz keine Modell-Zugangsdaten; UI und Roster funktionieren trotzdem. Mail-, Kalender- und Zeiterfassungs-Verbindungen sind nicht eingerichtet.

## Skills und Abhängigkeiten

Die optionale CLI `vercel-labs/skills` wird mit `mise run skills-install` eingerichtet. Einzelne Skills aus `mattpocock/skills` werden nur nach Prüfung hinzugefügt; siehe [`skills/README.md`](skills/README.md). Sie werden nicht ungeprüft beim Setup oder in CI nachgeladen.

Werkzeugversionen werden direkt in `mise.toml` gepflegt. Änderungen an Python-Testpaketen direkt in `tests/requirements.txt` versionieren und anschließend `mise run test` ausführen. `tests/requirements.txt` und `package-lock.json` gemeinsam prüfen und committen.
