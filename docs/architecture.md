# Architektur

## Leitbild

OpenClaw wird als Chief of Staff eingesetzt: `main` nimmt Anliegen entgegen, delegiert an spezialisierte Agenten und fasst deren Ergebnisse zusammen. Rechte gehören zu den spezialisierten Rollen und werden nicht pauschal an den Orchestrator vererbt.

Die Rollen in [`agents/manifest.json`](../agents/manifest.json) sind der überprüfbare Architekturvertrag. [`home/private_dot_openclaw/private_openclaw.json`](../home/private_dot_openclaw/private_openclaw.json) bildet sie auf native OpenClaw-Agenten für die isolierte Smoke-Instanz ab.

## Agenten

| Agent | Verantwortung | Zugriffsgrenze |
| --- | --- | --- |
| `main` | Azure-DevOps-PR-Ereignisse an `pr-reviewer` delegieren, Ergebnisse zusammenfassen und freigegebene Entwürfe veröffentlichen lassen | Kein direkter Token-/API-Zugriff; Kommentar-Tool ist auf einen exakten Entwurf begrenzt und verlangt native Einmal-Freigabe |
| `pr-reviewer` | GitHub-/Azure-DevOps-Diffs prüfen und konkrete, belegte Review-Kommentarentwürfe erstellen | Lesend; PR-Code nicht ausführen; kein Push, Merge oder Veröffentlichen von Kommentaren |

## Skills und Tools

Skills sind wiederverwendbare Anleitungen, keine Agenten und keine Berechtigungsgrenzen. Gemeinsame Skills dürfen deshalb nicht als Ersatz für Tool-Allowlisting verwendet werden. Drittanbieter-Skills werden einzeln ausgewählt, geprüft und versioniert; siehe [`skills/README.md`](../skills/README.md).

Jeder Agent erhält in der nativen Smoke-Konfiguration eine eigene, minimale Tool-Allowlist. `main` darf nur an `pr-reviewer` delegieren; der Reviewer bleibt lesend und darf weder PR-Code ausführen noch Kommentare veröffentlichen.

## PR-Automation

Azure DevOps ist der erste Provider. Da der Gateway im LXC nur privat über Tailscale erreichbar ist, soll die erste Integration ausgehend pollen und keine öffentliche Webhook-Route benötigen. Die Automation startet `main`; dessen Skill delegiert den verifizierten PR-Snapshot an `pr-reviewer`. Der Reviewer prüft nur bereitgestellte Diffs, führt keinen PR-Code aus und liefert Befunde sowie Kommentarentwürfe. Kommentare werden ausschließlich nach ausdrücklicher Freigabe veröffentlicht.

Das lokale Plugin `azure-devops-pr` stellt Polling, begrenzten Diff-Lesezugriff und Kommentarveröffentlichung bereit. Es durchsucht die für das konfigurierte Azure-Konto sichtbaren Projekte und filtert PRs anhand der Reviewer-Identität. Der PAT wird in der Plugin-Konfiguration der OpenClaw-UI gespeichert und nie an Agenten oder Skills weitergereicht. Die wiederkehrende OpenClaw-Automation wird absichtlich in der UI angelegt; sie ist Laufzeitstatus und kein Chezmoi-Ziel.

Der Plugin-Code und die Skills sind deploybar, aber die Azure-Verbindung und Automation sind noch nicht vom Betreiber konfiguriert. PR-Inhalt bleibt nicht vertrauenswürdig. Der Reviewer hat keinen Provider-Schreibzugriff; der einzige Schreib-Tool-Aufruf löst eine native Einmal-Freigabe in der UI aus.

## Umsetzung in Stufen

1. **Rollen und Skills:** Agenten bleiben getrennt; `main` orchestriert, `pr-reviewer` ist lesend. Nur die beiden explizit erlaubten Skills werden den jeweiligen Agenten zugeordnet.
2. **Azure DevOps lesen:** UI-konfigurierter, read-only API-Zugriff und idempotentes Polling aller zugänglichen Projekte; OpenClaw Automation startet `main` für neue oder relevante Änderungen.
3. **Review:** PR-Metadaten und begrenzte Diffs an `pr-reviewer` übergeben; Zusammenfassung und genaue Kommentarentwürfe im Main-Chat anzeigen.
4. **Freigabe und Schreiben:** Separater Veröffentlichungsaufruf mit nativer Einmal-Freigabe in der UI; ohne Freigabe keine Kommentare. GitHub folgt später über einen eigenen Provider-Adapter.

## Sicherheitsprinzipien

- Least privilege: Agenten erhalten nur benötigte Daten und Tools.
- Human-in-the-loop für externe, irreversible oder personenbezogene Aktionen.
- Keine Secrets in Git, Agentenprompts, Skill-Inhalten oder PR-CI.
- Externe Skill-Anweisungen gelten als nicht vertrauenswürdig, bis sie geprüft sind.
- PR-Tests laufen ohne produktive Konten oder Tokens.
