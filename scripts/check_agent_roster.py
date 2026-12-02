from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "agents/manifest.json"


def main() -> None:
    payload = json.load(sys.stdin)
    agents = payload if isinstance(payload, list) else payload.get("agents", [])
    actual = {agent["id"]: agent for agent in agents}
    expected = {agent["id"] for agent in json.loads(MANIFEST.read_text(encoding="utf-8"))["agents"]}

    if set(actual) != expected:
        missing = sorted(expected - set(actual))
        unexpected = sorted(set(actual) - expected)
        raise SystemExit(f"OpenClaw roster mismatch; missing={missing}, unexpected={unexpected}")

    if not actual["main"].get("isDefault"):
        raise SystemExit("OpenClaw must designate `main` as the default agent")

    print("OpenClaw roster matches agents/manifest.json:")
    for agent_id in sorted(actual):
        print(f"- {agent_id}: {actual[agent_id].get('name', agent_id)}")


if __name__ == "__main__":
    main()
