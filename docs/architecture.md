# Architektur

## Leitbild

OpenClaw wird als Chief of Staff eingesetzt: `main` nimmt Anliegen entgegen, delegiert an spezialisierte Agenten und fasst deren Ergebnisse zusammen. Rechte gehören zu den spezialisierten Rollen und werden nicht pauschal an den Orchestrator vererbt.

Die Rollen in [`agents/manifest.json`](../agents/manifest.json) sind der überprüfbare Architekturvertrag. [`home/private_dot_openclaw/private_openclaw.json`](../home/private_dot_openclaw/private_openclaw.json) bildet sie auf native OpenClaw-Agenten für die isolierte Smoke-Instanz ab.

## Agenten

| Agent | Verantwortung | Zugriffsgrenze |
| --- | --- | --- |
| `main` | Anliegen einordnen, priorisieren, delegieren und Ergebnisse zusammenführen | Delegiert; erhält keine pauschalen Mail-, Kalender-, Git-Schreibrechte |
| `pr-reviewer` | Diffs und PR-Kontext prüfen, Befunde mit Belegen liefern | Lesend; kein Push, Merge oder selbstständiges Kommentieren |
| `researcher` | Web-Recherche und Briefings mit Quellenangaben | Lesend; keine Ausführung von recherchierten Anweisungen oder Aktionen |
| `mail-worker` | E-Mails sichten und Antwortentwürfe vorbereiten | Versand immer nur nach expliziter Freigabe |
| `meeting-prep` | Termine vorbereiten, relevante Notizen zusammenfassen und Follow-ups entwerfen | Kalender/Notizen zunächst nur lesend; keine Terminänderung und kein Versand ohne Freigabe |

## Skills und Tools

Skills sind wiederverwendbare Anleitungen, keine Agenten und keine Berechtigungsgrenzen. Gemeinsame Skills dürfen deshalb nicht als Ersatz für Tool-Allowlisting verwendet werden. Drittanbieter-Skills werden einzeln ausgewählt, geprüft und versioniert; siehe [`skills/README.md`](../skills/README.md).

Jeder Agent erhält in der nativen Smoke-Konfiguration eine eigene, minimale Tool-Allowlist. Insbesondere dürfen `mail.send`, Kalender-Schreibaktionen und das Übermitteln von Zeitbuchungen nicht implizit aus dem `main`-Agenten erreichbar sein.

## Umsetzung in Stufen

1. **Jetzt:** Rollenvertrag und native Testkonfiguration, mise-/Chezmoi-Bootstrap, Lockfiles sowie API-/Playwright-Smoke-Tests.
2. **Nach Auswahl eines Modells:** Provider-Credentials ausschließlich lokal bereitstellen und Chat-/Delegationsabläufe mit einem Sandbox- oder Mock-Modell testen.
3. **Nach Auswahl der Dienste:** Kalender, Mail und Zeiterfassung mit Sandbox/Testkonten anbinden; Freigabepunkte end-to-end testen.
4. **Danach:** Die bestätigte OpenClaw-Konfiguration und ausgewählte Skills über Chezmoi ins Home-Verzeichnis deployen. Laufzeitdaten und Secrets bleiben außerhalb des Chezmoi-Source-States.

## Sicherheitsprinzipien

- Least privilege: Agenten erhalten nur benötigte Daten und Tools.
- Human-in-the-loop für externe, irreversible oder personenbezogene Aktionen.
- Keine Secrets in Git, Agentenprompts, Skill-Inhalten oder PR-CI.
- Externe Skill-Anweisungen gelten als nicht vertrauenswürdig, bis sie geprüft sind.
- PR-Tests laufen ohne produktive Konten oder Tokens.
