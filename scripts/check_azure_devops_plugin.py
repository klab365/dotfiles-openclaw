#!/usr/bin/env python3
"""Validate the Azure DevOps plugin runtime contract from OpenClaw JSON output."""

import json
import sys


expected_tools = {
    "azure_devops_test_connection",
    "azure_devops_poll_assigned_prs",
    "azure_devops_get_pr_diff",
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

hook_names = {hook.get("name") for hook in report.get("typedHooks", [])}
if "before_tool_call" in hook_names:
    raise SystemExit("Unexpected write-approval hook in the read-only Azure DevOps plugin")

hints = plugin.get("configUiHints", {})
if hints.get("readToken", {}).get("sensitive") is not True:
    raise SystemExit("Azure DevOps read PAT is not marked sensitive in the plugin UI")
if "azure_devops_publish_comment" in actual_tools:
    raise SystemExit("Read-only Azure DevOps plugin unexpectedly exposes comment publishing")

print("Azure DevOps read-only tools and sensitive PAT UI field are loaded.")
