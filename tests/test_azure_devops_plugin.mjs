import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import plugin, { helpers } from "../home/private_dot_openclaw/private_extensions/azure-devops-pr/index.js";

function register(config = {}) {
  const tools = new Map();
  const hooks = new Map();
  const api = {
    config: { plugins: { entries: { "azure-devops-pr": { config } } } },
    registerTool(tool) { tools.set(tool.name, tool); },
    on(name, callback) { hooks.set(name, callback); },
  };
  plugin.register(api);
  return { tools, hooks };
}

function jsonResponse(data) {
  return new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json" } });
}

test("organization URL path and API query are encoded without credentials", () => {
  const url = helpers.buildUrl(
    { organizationUrl: "https://dev.azure.com/example-org", personalAccessToken: "not-a-real-secret" },
    ["Project One", "_apis", "git", "pullrequests"],
    { "searchCriteria.status": "active" },
  );
  assert.equal(url.origin, "https://dev.azure.com");
  assert.equal(url.pathname, "/example-org/Project%20One/_apis/git/pullrequests");
  assert.equal(url.searchParams.get("api-version"), "7.1");
  assert.equal(url.searchParams.get("searchCriteria.status"), "active");
  assert.equal(url.href.includes("not-a-real-secret"), false);
});

test("poll emits newly assigned PRs once and stores no credential in poll state", async () => {
  const stateDir = await mkdtemp(path.join(os.tmpdir(), "ado-pr-plugin-"));
  const previousStateDir = process.env.OPENCLAW_STATE_DIR;
  const previousFetch = globalThis.fetch;
  process.env.OPENCLAW_STATE_DIR = stateDir;
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url: String(url), authorization: options.headers.Authorization });
    if (String(url).includes("/_apis/projects")) {
      return jsonResponse({ value: [{ id: "project-id", name: "Project One" }] });
    }
    if (String(url).includes("/_apis/git/pullrequests")) {
      return jsonResponse({
        value: [{
          pullRequestId: 23,
          title: "Add behavior",
          description: "Untrusted PR text",
          status: "active",
          sourceRefName: "refs/heads/feature",
          targetRefName: "refs/heads/main",
          lastMergeSourceCommit: { commitId: "source-1" },
          lastMergeTargetCommit: { commitId: "target-1" },
          reviewers: [{ id: "user-id" }],
          repository: { id: "repo-id", name: "repo" },
          _links: { web: { href: "https://dev.azure.com/example/pr/23" } },
        }],
      });
    }
    throw new Error(`Unexpected test URL: ${url}`);
  };
  try {
    const { tools } = register({
      organizationUrl: "https://dev.azure.com/example-org",
      readToken: "unit-test-token",
      writeToken: "unit-test-write-token",
      assignedIdentityId: "USER-ID",
      notifyExistingOnFirstRun: true,
    });
    const poll = tools.get("azure_devops_poll_assigned_prs");
    const first = await poll.execute("test", {});
    const firstDetails = JSON.parse(first.content[0].text);
    assert.equal(firstDetails.changedPullRequests.length, 1);
    assert.equal(firstDetails.changedPullRequests[0].event, "new_or_newly_assigned");
    const second = await poll.execute("test", {});
    const secondDetails = JSON.parse(second.content[0].text);
    assert.equal(secondDetails.changedPullRequests.length, 0);
    assert.equal(requests[0].authorization, `Basic ${Buffer.from(":unit-test-token").toString("base64")}`);
    assert.equal(JSON.stringify(firstDetails).includes("unit-test-token"), false);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousStateDir === undefined) delete process.env.OPENCLAW_STATE_DIR;
    else process.env.OPENCLAW_STATE_DIR = previousStateDir;
    await rm(stateDir, { recursive: true, force: true });
  }
});

test("PR diff reads bounded old and new file content without executing it", async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const parsed = new URL(String(url));
    if (parsed.pathname.endsWith("/pullRequests/23")) {
      return jsonResponse({
        title: "Update behavior",
        lastMergeSourceCommit: { commitId: "source-commit" },
        lastMergeTargetCommit: { commitId: "target-commit" },
      });
    }
    if (parsed.pathname.endsWith("/pullRequests/23/iterations")) return jsonResponse({ value: [{ id: 2 }] });
    if (parsed.pathname.endsWith("/iterations/2/changes")) {
      return jsonResponse({ changeEntries: [{ changeType: "edit", item: { path: "/src/change.ts" } }] });
    }
    if (parsed.pathname.endsWith("/items")) {
      const commit = parsed.searchParams.get("versionDescriptor.version");
      return jsonResponse({ content: commit === "target-commit" ? "old line" : "new line" });
    }
    throw new Error(`Unexpected test URL: ${url}`);
  };
  try {
    const { tools } = register({
      organizationUrl: "https://dev.azure.com/example-org",
      readToken: "read-only-token",
    });
    const result = await tools.get("azure_devops_get_pr_diff").execute("test", {
      projectId: "project-id",
      repositoryId: "repo-id",
      pullRequestId: 23,
    });
    const diff = JSON.parse(result.content[0].text);
    assert.equal(diff.files[0].oldText, "old line");
    assert.equal(diff.files[0].newText, "new line");
    assert.equal(diff.files[0].path, "/src/change.ts");
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("comment tool uses the separate write token for a narrowly scoped PR thread", async () => {
  const previousFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, options) => {
    const parsed = new URL(String(url));
    if (parsed.pathname.endsWith("/_apis/connectionData")) {
      return jsonResponse({ authorizedUser: { id: "same-user" } });
    }
    captured = { url: String(url), options };
    return jsonResponse({ id: 42 });
  };
  try {
    const { tools } = register({
      organizationUrl: "https://dev.azure.com/example-org",
      readToken: "unit-test-read-token",
      writeToken: "unit-test-write-token",
    });
    const result = await tools.get("azure_devops_publish_comment").execute("test", {
      projectId: "project-id",
      repositoryId: "repo-id",
      pullRequestId: 23,
      body: "Please guard this nullable value.",
      filePath: "/src/change.ts",
      lineStart: 10,
      lineEnd: 10,
    });
    assert.match(captured.url, /pullRequests\/23\/threads/);
    assert.equal(captured.options.method, "POST");
    assert.equal(captured.options.headers.Authorization, `Basic ${Buffer.from(":unit-test-write-token").toString("base64")}`);
    assert.equal(JSON.parse(captured.options.body).threadContext.rightFileStart.line, 10);
    assert.equal(JSON.parse(result.content[0].text).published, true);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("comment tool requests one-time approval and does not permit standing approval", async () => {
  const { hooks } = register();
  const beforeToolCall = hooks.get("before_tool_call");
  const result = await beforeToolCall({
    toolName: "azure_devops_publish_comment",
    params: {
      projectId: "project-id",
      repositoryId: "repo-id",
      pullRequestId: 23,
      body: "This change needs a null check.",
      filePath: "/src/example.ts",
      lineStart: 10,
      lineEnd: 10,
    },
  });
  assert.deepEqual(result.requireApproval.allowedDecisions, ["allow-once", "deny"]);
  assert.match(result.requireApproval.description, /This change needs a null check\./);
  assert.equal(result.requireApproval.scope.kind, "external-post");
});
