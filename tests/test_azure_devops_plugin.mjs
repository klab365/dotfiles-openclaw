import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createPlugin, helpers } from "../home/private_dot_openclaw/private_extensions/azure-devops-pr/index.js";

function fakeSdk({ coreApi = {}, gitApi = {}, locationsApi = {} } = {}) {
  const handlers = [];
  class WebApi {
    constructor(url, authHandler) {
      this.url = url;
      this.authHandler = authHandler;
      handlers.push({ url, token: authHandler.token });
    }
    async getCoreApi() { return coreApi; }
    async getGitApi() { return gitApi; }
    async getLocationsApi() { return locationsApi; }
  }
  return {
    handlers,
    getPersonalAccessTokenHandler(token) { return { token }; },
    WebApi,
  };
}

function register(config = {}, sdk = fakeSdk()) {
  const tools = new Map();
  const hooks = new Map();
  const api = {
    config: { plugins: { entries: { "azure-devops-pr": { config } } } },
    registerTool(tool) { tools.set(tool.name, tool); },
    on(name, callback) { hooks.set(name, callback); },
  };
  createPlugin(sdk).register(api);
  return { tools, hooks, sdk };
}

test("fingerprint ignores unrelated timestamp changes but detects material PR updates", () => {
  const first = { title: "A", lastUpdatedDate: "one", lastMergeSourceCommit: { commitId: "sha1" } };
  const laterTimestamp = { ...first, lastUpdatedDate: "two" };
  const changedSource = { ...first, lastMergeSourceCommit: { commitId: "sha2" } };
  assert.equal(helpers.fingerprint(first), helpers.fingerprint(laterTimestamp));
  assert.notEqual(helpers.fingerprint(first), helpers.fingerprint(changedSource));
});

test("connection test verifies identity and project access without polling PRs", async () => {
  const sdk = fakeSdk({
    coreApi: { async getProjects() { return { value: [{ id: "one" }, { id: "two" }] }; } },
    locationsApi: { async getConnectionData() { return { authorizedUser: { id: "test-user" } }; } },
  });
  const { tools } = register({
    organizationUrl: "https://dev.azure.com/example-org",
    readToken: "read-only-token",
  }, sdk);
  const result = await tools.get("azure_devops_test_connection").execute("test", {});
  const status = JSON.parse(result.content[0].text);
  assert.equal(status.connected, true);
  assert.equal(status.identityId, "test-user");
  assert.equal(status.visibleProjectCount, 2);
  assert.equal(sdk.handlers[0].url, "https://dev.azure.com/example-org");
  assert.equal(sdk.handlers[0].token, "read-only-token");
});

test("poll emits newly assigned PRs once and stores no credential in poll state", async () => {
  const stateDir = await mkdtemp(path.join(os.tmpdir(), "ado-pr-plugin-"));
  const previousStateDir = process.env.OPENCLAW_STATE_DIR;
  process.env.OPENCLAW_STATE_DIR = stateDir;
  try {
    const project = { id: "project-id", name: "Project One" };
    const pr = {
      pullRequestId: 23,
      title: "Add behavior",
      description: "Untrusted PR text",
      status: 1,
      sourceRefName: "refs/heads/feature",
      targetRefName: "refs/heads/main",
      lastMergeSourceCommit: { commitId: "source-1" },
      lastMergeTargetCommit: { commitId: "target-1" },
      reviewers: [{ id: "user-id" }],
      repository: { id: "repo-id", name: "repo" },
      _links: { web: { href: "https://dev.azure.com/example/pr/23" } },
    };
    const sdk = fakeSdk({
      coreApi: { async getProjects() { return { value: [project] }; } },
      gitApi: {
        async getPullRequestsByProject(_projectId, searchCriteria) {
          assert.equal(searchCriteria.reviewerId, "user-id");
          return [pr];
        },
      },
    });
    const { tools } = register({
      organizationUrl: "https://dev.azure.com/example-org",
      readToken: "unit-test-token",
      assignedIdentityId: "USER-ID",
      notifyExistingOnFirstRun: true,
    }, sdk);
    const poll = tools.get("azure_devops_poll_assigned_prs");
    const first = await poll.execute("test", {});
    const firstDetails = JSON.parse(first.content[0].text);
    assert.equal(firstDetails.changedPullRequests.length, 1);
    assert.equal(firstDetails.changedPullRequests[0].event, "new_or_newly_assigned");
    const second = await poll.execute("test", {});
    const secondDetails = JSON.parse(second.content[0].text);
    assert.equal(secondDetails.changedPullRequests.length, 0);
    assert.equal(sdk.handlers[0].token, "unit-test-token");
    assert.equal(JSON.stringify(firstDetails).includes("unit-test-token"), false);
  } finally {
    if (previousStateDir === undefined) delete process.env.OPENCLAW_STATE_DIR;
    else process.env.OPENCLAW_STATE_DIR = previousStateDir;
    await rm(stateDir, { recursive: true, force: true });
  }
});

test("PR diff reads bounded old and new file content without executing it", async () => {
  const sdk = fakeSdk({
    gitApi: {
      async getPullRequest() {
        return {
          title: "Update behavior",
          lastMergeSourceCommit: { commitId: "source-commit" },
          lastMergeTargetCommit: { commitId: "target-commit" },
        };
      },
      async getPullRequestIterations() { return [{ id: 2 }]; },
      async getPullRequestIterationChanges() {
        return { changeEntries: [{ changeType: "edit", item: { path: "/src/change.ts" } }] };
      },
      async getItem(_repo, _path, _project, _scope, _recursion, _metadata, _latest, _download, version) {
        return { content: version.version === "target-commit" ? "old line" : "new line" };
      },
    },
  });
  const { tools } = register({
    organizationUrl: "https://dev.azure.com/example-org",
    readToken: "read-only-token",
  }, sdk);
  const result = await tools.get("azure_devops_get_pr_diff").execute("test", {
    projectId: "project-id",
    repositoryId: "repo-id",
    pullRequestId: 23,
  });
  const diff = JSON.parse(result.content[0].text);
  assert.equal(diff.files[0].oldText, "old line");
  assert.equal(diff.files[0].newText, "new line");
  assert.equal(diff.files[0].path, "/src/change.ts");
});

test("comment tool uses the separate write token for a narrowly scoped PR thread", async () => {
  let captured;
  const sdk = fakeSdk({
    gitApi: {
      async createThread(thread, repositoryId, pullRequestId, projectId) {
        captured = { thread, repositoryId, pullRequestId, projectId };
        return { id: 42 };
      },
    },
  });
  const { tools } = register({
    organizationUrl: "https://dev.azure.com/example-org",
    readToken: "unit-test-read-token",
    writeToken: "unit-test-write-token",
    assignedIdentityId: "same-user",
  }, sdk);
  const result = await tools.get("azure_devops_publish_comment").execute("test", {
    projectId: "project-id",
    repositoryId: "repo-id",
    pullRequestId: 23,
    body: "Please guard this nullable value.",
    filePath: "/src/change.ts",
    lineStart: 10,
    lineEnd: 10,
  });
  assert.equal(captured.repositoryId, "repo-id");
  assert.equal(captured.pullRequestId, 23);
  assert.equal(captured.projectId, "project-id");
  assert.equal(captured.thread.threadContext.rightFileStart.line, 10);
  assert.equal(sdk.handlers[0].token, "unit-test-write-token");
  assert.equal(JSON.parse(result.content[0].text).published, true);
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
