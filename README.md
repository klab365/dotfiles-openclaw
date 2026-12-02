# OpenClaw Chief of Staff

Dotfiles- und Konfigurations-Repository für OpenClaw. **Chezmoi verwaltet alle Dateien im Home-Verzeichnis**; mise stellt die Projektwerkzeuge bereit und orchestriert Setup und Tests. Die Dokumentation liegt unter [`docs/`](docs/README.md), das Agentenmanifest unter [`agents/manifest.json`](agents/manifest.json).

## Setup: mise und Chezmoi

mise selbst ist die einzige einmalige Voraussetzung und wird außerhalb dieses Repositories installiert – etwa über den System-Paketmanager oder den [offiziellen Installer](https://mise.jdx.dev/installing-mise.html). Es gibt absichtlich kein `bootstrap.sh`.

Nach dem Klonen des Repositories:

```sh
mise trust
mise install --locked python node chezmoi
mise run dotfiles-diff
mise run dotfiles-apply
```

`mise install` installiert die drei in `mise.toml` und `mise.lock` gepinnten Projektwerkzeuge, darunter Chezmoi. `dotfiles-diff` zeigt zuerst die Zieländerungen; `dotfiles-apply` lässt Chezmoi sie anwenden. Chezmoi verwendet den lokalen Repository-Checkout als Source. `.chezmoiroot` begrenzt die verwalteten Home-Dateien auf `home/`; Projektcode und Docker-Konfiguration werden nicht ins Home-Verzeichnis kopiert. Bei Konflikten wird kein `--force` verwendet.

Optional: Für die Skills-CLI zusätzlich `mise run skills-install` ausführen; sie ist nicht für Dotfiles oder den OpenClaw-Smoke-Test erforderlich.

Alle fünf Agenten-Workspaces enthalten verwaltete `AGENTS.md`, `IDENTITY.md`, `SOUL.md`, `USER.md` und `BOOTSTRAP.md` mit rollenbezogenen Anweisungen. Die `BOOTSTRAP.md` kennzeichnet jeden Workspace als eingerichtet und verhindert das Erststart-Interview nach Name, Vibe und Emoji. Unbekannte persönliche Angaben werden nicht angenommen. Alle Rollen besitzen außerdem einen Namen und ein Emoji in der OpenClaw-Konfiguration.

Chezmoi verwaltet derzeit:

- `~/.config/mise/config.toml` und Bash/Zsh/Fish-Integration – mise-Defaults und Shell-Aktivierung
- `~/.openclaw/openclaw.json` und `~/.openclaw/workspace/` – OpenClaw-Konfiguration und Rollen-Anweisungen
- `~/.local/bin/openclaw-health` – kleiner verwalteter Health-Check

OpenClaw-Datenbanken, Sessions, Auth-Profile und Secrets bleiben Runtime-Daten und werden nicht von Chezmoi versioniert. Die Host-Konfiguration bindet den Gateway nur an Loopback. Docker überschreibt sie für das interne Testnetz mit Token-Auth; veröffentlicht wird der Port weiterhin nur auf `127.0.0.1`.

## OpenClaw ausprobieren

```sh
mise run smoke-test
```

Der OpenClaw-Container führt beim Start `mise install --locked` aus und lässt danach Chezmoi die Dotfiles aus dem ins Image kopierten Repository-Source anwenden. So werden die fünf Rollen aus `agents/manifest.json` tatsächlich im Container eingerichtet. Die Task validiert die native Konfiguration, prüft das Agenten-Roster und gibt eine kurzlebige Control-UI-Pairing-URL aus. Öffne sie lokal innerhalb von zehn Minuten; behandle sie wie ein Zugangstoken. Die Instanz läuft auf `http://127.0.0.1:18789/`.

Für einen echten Ollama-Cloud-Aufruf die lokale, ignorierte Env-Datei anlegen, den eigenen API-Key eintragen und dann denselben Smoke-Test starten:

```sh
cp .env.example .env
# OLLAMA_API_KEY=... in .env setzen
mise run smoke-test
```

Wenn ein Key vorhanden ist, sendet die Task eine Anfrage an `ollama-cloud/minimax-m3`; ohne Key wird der Modellaufruf übersprungen. Für einen reinen UI-/Roster-Start trotz vorhandenem Key: `OPENCLAW_SKIP_MODEL_SMOKE=1 mise run smoke-test`. Der Aufruf verbraucht Ollama-Cloud-Kontingent. `.env` wird nicht eingecheckt. Die PR-/Playwright-Tests verwenden ausschließlich `.env.example` ohne API-Key.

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

## Skills und Lockfiles

Die optionale CLI `vercel-labs/skills` wird mit `mise run skills-install` eingerichtet. Einzelne Skills aus `mattpocock/skills` werden nur nach Prüfung hinzugefügt; siehe [`skills/README.md`](skills/README.md). Sie werden nicht ungeprüft beim Setup oder in CI nachgeladen.

Nach einer Tool-Version-Änderung `mise run lock` ausführen. Änderungen an Python-Testpaketen direkt in `tests/requirements.txt` versionieren und anschließend `mise run test` ausführen.

`mise.lock`, `tests/requirements.txt` und `package-lock.json` gemeinsam prüfen und committen.
