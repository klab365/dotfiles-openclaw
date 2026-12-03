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
    coreApi: { async getProjects() { return [{ id: "one" }, { id: "two" }]; } },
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
      coreApi: { async getProjects() { return [project]; } },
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

test("diff returns every file in pages and pins them to the polled source revision", async () => {
  const changes = ["a.ts", "b.ts", "c.ts"].map((filePath, index) => ({
    changeType: 2,
    changeTrackingId: index + 1,
    item: { path: `/src/${filePath}` },
  }));
  const sdk = fakeSdk({
    coreApi: {
      async getProject(name) {
        assert.equal(name, "Roche - Multisensor Testsystem BGE");
        return { id: "project-id" };
      },
    },
    gitApi: {
      async getRepository(name, projectId) {
        assert.equal(name, "OscarClient");
        assert.equal(projectId, "project-id");
        return { id: "repo-id" };
      },
      async getPullRequest() {
        return {
          title: "Update behavior",
          lastMergeSourceCommit: { commitId: "source-commit" },
          lastMergeTargetCommit: { commitId: "target-commit" },
        };
      },
      async getPullRequestReviewers() { return [{ id: "user-id" }]; },
      async getPullRequestIterations() { return [{ id: 2 }]; },
      async getPullRequestIterationChanges(_repo, _pr, _iteration, _project, _top, skip) {
        const entries = changes.slice(skip, skip + 2);
        return { changeEntries: entries, nextSkip: skip + entries.length < changes.length ? skip + entries.length : 0 };
      },
      async getItem(_repo, filePath, _project, _scope, _recursion, _metadata, _latest, _download, version) {
        return { content: `${version.version === "target-commit" ? "old" : "new"}: ${filePath}` };
      },
    },
  });
  const { tools } = register({
    organizationUrl: "https://dev.azure.com/konplan",
    readToken: "read-only-token",
    assignedIdentityId: "user-id",
  }, sdk);
  const getDiff = tools.get("azure_devops_get_pr_diff");
  const first = JSON.parse((await getDiff.execute("test", {
    organization: "konplan",
    projectName: "Roche - Multisensor Testsystem BGE",
    repositoryName: "OscarClient",
    pullRequestId: 23,
    expectedSourceCommit: "source-commit",
    fileOffset: 0,
    fileLimit: 2,
  })).content[0].text);
  const second = JSON.parse((await getDiff.execute("test", {
    organization: "konplan",
    projectName: "Roche - Multisensor Testsystem BGE",
    repositoryName: "OscarClient",
    pullRequestId: 23,
    expectedSourceCommit: "source-commit",
    fileOffset: first.nextFileOffset,
    fileLimit: 2,
  })).content[0].text);
  assert.equal(first.totalFiles, 3);
  assert.equal(first.hasMore, true);
  assert.equal(first.files.length, 2);
  assert.match(first.files[0].patch, /-old: \/src\/a\.ts/);
  assert.equal(second.hasMore, false);
  assert.equal(second.files.length, 1);
  assert.match(second.files[0].patch, /\+new: \/src\/c\.ts/);
  await assert.rejects(
    getDiff.execute("test", { organization: "konplan", projectName: "Roche - Multisensor Testsystem BGE", repositoryName: "OscarClient", pullRequestId: 23, expectedSourceCommit: "stale" }),
    /source revision changed/,
  );
});

test("the plugin exposes no comment publisher or approval hook", () => {
  const { tools, hooks } = register();
  assert.ok(tools.has("azure_devops_test_connection"));
  assert.ok(tools.has("azure_devops_poll_assigned_prs"));
  assert.ok(tools.has("azure_devops_get_pr_diff"));
  assert.equal(tools.has("azure_devops_publish_comment"), false);
  assert.equal(hooks.has("before_tool_call"), false);
});
