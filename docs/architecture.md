# Architektur

## Leitbild

OpenClaw wird als Chief of Staff eingesetzt: `main` nimmt Anliegen entgegen, delegiert an spezialisierte Agenten und fasst deren Ergebnisse zusammen. Rechte gehören zu den spezialisierten Rollen und werden nicht pauschal an den Orchestrator vererbt.

Die Rollen in [`agents/manifest.json`](../agents/manifest.json) sind der überprüfbare Architekturvertrag. [`home/private_dot_openclaw/private_openclaw.json`](../home/private_dot_openclaw/private_openclaw.json) bildet sie auf native OpenClaw-Agenten für die isolierte Smoke-Instanz ab.

## Agenten

| Agent | Verantwortung | Zugriffsgrenze |
| --- | --- | --- |
| `main` | Verifizierte PR-Ereignisse von GitHub und Azure DevOps an `pr-reviewer` delegieren und Ergebnisse zusammenfassen | Keine direkten Provider-Schreibaktionen; Kommentare nur als Entwurf, Veröffentlichung braucht menschliche Freigabe |
| `pr-reviewer` | GitHub-/Azure-DevOps-Diffs prüfen und konkrete, belegte Review-Kommentarentwürfe erstellen | Lesend; PR-Code nicht ausführen; kein Push, Merge oder Veröffentlichen von Kommentaren |

## Skills und Tools

Skills sind wiederverwendbare Anleitungen, keine Agenten und keine Berechtigungsgrenzen. Gemeinsame Skills dürfen deshalb nicht als Ersatz für Tool-Allowlisting verwendet werden. Drittanbieter-Skills werden einzeln ausgewählt, geprüft und versioniert; siehe [`skills/README.md`](../skills/README.md).

Jeder Agent erhält in der nativen Smoke-Konfiguration eine eigene, minimale Tool-Allowlist. `main` darf nur an `pr-reviewer` delegieren; der Reviewer bleibt lesend und darf weder PR-Code ausführen noch Kommentare veröffentlichen.

## PR-Automation

Azure DevOps ist der erste Provider. Da der Gateway im LXC nur privat über Tailscale erreichbar ist, soll die erste Integration ausgehend pollen und keine öffentliche Webhook-Route benötigen. Die Automation startet `main`; dessen Skill delegiert den verifizierten PR-Snapshot an `pr-reviewer`. Der Reviewer prüft nur bereitgestellte Diffs, führt keinen PR-Code aus und liefert Befunde sowie Kommentarentwürfe. Kommentare werden ausschließlich nach ausdrücklicher Freigabe veröffentlicht.

Die Skills `azure-devops-pr-monitor` und `azure-devops-pr-review` legen derzeit nur den Agentenablauf und das Review-Format fest. Ein Azure-DevOps-API-Connector, Polling-Job und Freigabe-Tool sind noch nicht eingerichtet. Der geplante Connector soll alle für das angemeldete Azure-Konto sichtbaren Projekte durchsuchen und PRs anhand der Reviewer-Identität filtern. Zugangsdaten gehören in OpenClaws lokale UI-/Secret-Konfiguration, nie in Git oder den Modellkontext.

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
