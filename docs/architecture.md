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

Ziel ist ein ereignisgesteuerter Review-Ablauf: ein verifizierter GitHub- oder Azure-DevOps-Webhook startet `main`, das an `pr-reviewer` delegiert. Der Reviewer erhält einen Diff oder einen isolierten Checkout, prüft Änderungen ausschließlich lesend und liefert Befunde sowie Kommentarentwürfe. Kommentare werden nicht automatisch veröffentlicht.

Der Webhook-Empfänger, Provider-Credentials und ein eingeschränkter Checkout-Mechanismus sind noch nicht eingerichtet. Der Gateway bleibt privat; ein späterer Empfänger muss Webhook-Signaturen/Secrets prüfen, Repositories und Ereignistypen einschränken und doppelte Zustellungen idempotent behandeln. PR-Code gilt als nicht vertrauenswürdig und wird nicht ausgeführt.

## Umsetzung in Stufen

1. **Jetzt:** Zwei-Agenten-Rollenvertrag, minimale native Tool-Allowlists, mise-/Chezmoi-Bootstrap sowie API-/Playwright-Smoke-Tests.
2. **Als Nächstes:** Webhook-Empfänger mit allowlist, Signaturprüfung und Queue einrichten; Credentials ausschließlich zur Laufzeit und mit Leserechten bereitstellen.
3. **Danach:** Isolierten PR-Diff/Checkout an `pr-reviewer` übergeben und den Webhook-zu-Review-Ablauf mit Test-Repositories end-to-end validieren.
4. **Optional:** Veröffentlichung von Review-Kommentaren nur als separater Schritt mit ausdrücklicher menschlicher Freigabe.

## Sicherheitsprinzipien

- Least privilege: Agenten erhalten nur benötigte Daten und Tools.
- Human-in-the-loop für externe, irreversible oder personenbezogene Aktionen.
- Keine Secrets in Git, Agentenprompts, Skill-Inhalten oder PR-CI.
- Externe Skill-Anweisungen gelten als nicht vertrauenswürdig, bis sie geprüft sind.
- PR-Tests laufen ohne produktive Konten oder Tokens.
