#!/usr/bin/env python3
"""Validate the Azure DevOps plugin runtime contract from OpenClaw JSON output."""

import json
import sys


expected_tools = {
    "azure_devops_test_connection",
    "azure_devops_poll_assigned_prs",
    "azure_devops_get_pr_diff",
    "azure_devops_publish_comment",
}

try:
    report = json.load(sys.stdin)
except json.JSONDecodeError as error:
    raise SystemExit(f"Invalid OpenClaw plugin inspection JSON: {error}") from error

plugin = report.get("plugin", {})
if plugin.get("id") != "azure-devops-pr" or plugin.get("status") != "loaded":
    raise SystemExit(f"Azure DevOps plugin is not loaded: {plugin.get('status')!r}")

actual_tools = set(plugin.get("toolNames", []))
if actual_tools != expected_tools:
    raise SystemExit(f"Unexpected Azure DevOps tools: {sorted(actual_tools)}")

approval_hooks = {hook.get("name") for hook in report.get("typedHooks", [])}
if "before_tool_call" not in approval_hooks:
    raise SystemExit("Azure DevOps publication approval hook is missing")

hints = plugin.get("configUiHints", {})
if any(hints.get(field, {}).get("sensitive") is not True for field in ("readToken", "writeToken")):
    raise SystemExit("Azure DevOps read/write PAT fields are not marked sensitive in the plugin UI")

print("Azure DevOps plugin tools, UI credential hint, and publication approval hook are loaded.")
