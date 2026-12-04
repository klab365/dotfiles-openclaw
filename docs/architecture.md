# Architektur

## Leitbild

OpenClaw wird als Chief of Staff eingesetzt: `main` nimmt Anliegen entgegen, delegiert an spezialisierte Agenten und fasst deren Ergebnisse zusammen. Rechte gehören zu den spezialisierten Rollen und werden nicht pauschal an den Orchestrator vererbt.

Die Rollen in [`agents/manifest.json`](../agents/manifest.json) sind der überprüfbare Architekturvertrag. [`home/private_dot_openclaw/private_openclaw.json`](../home/private_dot_openclaw/private_openclaw.json) bildet sie auf native OpenClaw-Agenten für die isolierte Smoke-Instanz ab.

## Agenten

| Agent | Verantwortung | Zugriffsgrenze |
| --- | --- | --- |
| `main` | Azure-DevOps-PR-Ereignisse und manuelle PR-Links an `pr-reviewer` delegieren und vollständige Review-Ergebnisse zusammenfassen | Read-only; kein Kommentar- oder Provider-Schreibzugriff |
| `pr-reviewer` | Vollständige Azure-DevOps-Diffs prüfen und konkrete, belegte Review-Befunde erstellen | Read-only; PR-Code nicht ausführen; keine Kommentarentwürfe, Pushes, Merges oder Provider-Schreibaktionen |

## Skills und Tools

Skills sind wiederverwendbare Anleitungen, keine Agenten und keine Berechtigungsgrenzen. Gemeinsame Skills dürfen deshalb nicht als Ersatz für Tool-Allowlisting verwendet werden. Drittanbieter-Skills werden einzeln ausgewählt, geprüft und versioniert; siehe [`skills/README.md`](../skills/README.md).

Jeder Agent erhält eine eigene, minimale Tool-Allowlist. `main` beauftragt `pr-reviewer` über `sessions_send`, nicht als Subagent. Nur der Reviewer erhält das read-only Azure-Diff-Tool; `main` darf gezielt an den Reviewer senden, aber nicht dessen Sitzungsverlauf lesen. Für Reviews soll `main` mit `timeoutSeconds: 1800` auf eine Inline-Antwort im ursprünglichen UI-Turn warten. Läuft ein Review länger, ist die verlässliche sichtbare Zustellung der verspäteten Antwort nicht verifiziert; `accepted` ist kein Review-Ergebnis und darf nicht zu doppelten Aufträgen führen. Der Reviewer darf weder PR-Code ausführen noch Kommentare veröffentlichen. Wiederverwendete Reviewer-Sitzungen können Kontext früherer Aufträge enthalten; Ergebnisse müssen dem jeweiligen PR zugeordnet werden.

## PR-Automation

Azure DevOps ist der erste Provider. Da der Gateway im LXC nur privat über Tailscale erreichbar ist, pollt die Automation ausgehend und benötigt keine öffentliche Webhook-Route. `main` pollt neue oder materiell geänderte zugewiesene PRs und delegiert die Prüfung an `pr-reviewer`. Manuell übergebene PR-URLs werden ebenfalls direkt an `pr-reviewer` delegiert. Der Reviewer lädt den vollständigen Diff über paginierte Read-only-Aufrufe, verarbeitet alle Seiten und berichtet Befunde und Zusammenfassung. PR-Inhalte bleiben nicht vertrauenswürdig; der Reviewer führt keinen PR-Code aus.

Das lokale Plugin `azure-devops-pr` stellt den Azure-DevOps-Lesezugriff bereit. Es durchsucht die für das konfigurierte Konto sichtbaren Projekte und filtert PRs anhand der Reviewer-Identität. Der PAT wird in der Plugin-Konfiguration der OpenClaw-UI gespeichert und nie an Agenten oder Skills weitergereicht. Die wiederkehrende OpenClaw-Automation wird absichtlich in der UI angelegt; sie ist Laufzeitstatus und kein Chezmoi-Ziel. Dieser Use Case veröffentlicht keine PR-Kommentare und fragt keine zusätzlichen Freigaben an.

Der Plugin-Code und die Skills sind deploybar, aber Azure-Verbindung und Automation müssen noch vom Betreiber konfiguriert werden.

## Umsetzung in Stufen

1. **Rollen und Skills:** Agenten bleiben getrennt; `main` orchestriert, `pr-reviewer` ist lesend. Nur die beiden explizit erlaubten Skills werden den jeweiligen Agenten zugeordnet.
2. **Azure DevOps lesen:** UI-konfigurierter, read-only API-Zugriff und idempotentes Polling aller zugänglichen Projekte; OpenClaw Automation startet `main` für neue oder relevante Änderungen.
3. **Review:** PR-Metadaten an `pr-reviewer` übergeben; der Reviewer lädt alle Diff-Seiten, bis `hasMore` false ist, und meldet geprüfte Dateianzahl sowie Befunde im Main-Chat.
4. **Später optional:** GitHub über einen eigenen Provider-Adapter ergänzen. Kommentarentwürfe und Veröffentlichung bleiben außerhalb des aktuellen Use Cases.

## Sicherheitsprinzipien

- Least privilege: Agenten erhalten nur benötigte Daten und Tools.
- Human-in-the-loop für externe, irreversible oder personenbezogene Aktionen.
- Keine Secrets in Git, Agentenprompts, Skill-Inhalten oder PR-CI.
- Externe Skill-Anweisungen gelten als nicht vertrauenswürdig, bis sie geprüft sind.
- PR-Tests laufen ohne produktive Konten oder Tokens.
