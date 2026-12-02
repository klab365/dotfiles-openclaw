import json
from pathlib import Path

from klab_pytest_toolkit_web import ResponseValidatorFactory

ROOT = Path(__file__).resolve().parents[1]


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def test_agent_manifest_matches_schema() -> None:
    manifest = load_json(ROOT / "agents/manifest.json")
    schema = load_json(ROOT / "agents/manifest.schema.json")
    validator = ResponseValidatorFactory().create_json_validator(schema=schema)

    assert validator.validate_response(manifest), validator.get_last_error()


def test_expected_chief_of_staff_roles_are_present() -> None:
    manifest = load_json(ROOT / "agents/manifest.json")
    agent_ids = {agent["id"] for agent in manifest["agents"]}

    assert agent_ids == {
        "main",
        "pr-reviewer",
        "researcher",
        "mail-worker",
        "meeting-prep",
    }


def test_external_actions_are_explicitly_gated() -> None:
    manifest = load_json(ROOT / "agents/manifest.json")
    agents = {agent["id"]: agent for agent in manifest["agents"]}

    assert agents["mail-worker"]["requires_approval"] == ["mail.send"]
    assert "calendar.write" in agents["meeting-prep"]["requires_approval"]
    assert "mail.send" in agents["meeting-prep"]["requires_approval"]
    assert agents["pr-reviewer"]["read_only"] is True
    assert agents["researcher"]["read_only"] is True
    assert agents["meeting-prep"]["read_only"] is True


def test_agent_ids_are_unique() -> None:
    manifest = load_json(ROOT / "agents/manifest.json")
    agent_ids = [agent["id"] for agent in manifest["agents"]]

    assert len(agent_ids) == len(set(agent_ids))
