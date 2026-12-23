import assert from "node:assert/strict";
import { test } from "node:test";
import type { DashWorkspace } from "./model";
import { findRelatedWorkspaces } from "./related";

function workspace(id: string, overrides: Partial<DashWorkspace> = {}): DashWorkspace {
  return {
    id,
    serverId: "local",
    hostLabel: "Local",
    projectId: "p1",
    projectName: "app",
    projectRootPath: "/repo/app",
    projectCustomIconRevision: null,
    name: id,
    kind: "worktree",
    branch: null,
    labels: [],
    status: "done",
    archivingAt: null,
    hasUncommittedChanges: null,
    unpushedCommitCount: null,
    diffStat: null,
    hasRunningServices: false,
    pullRequest: null,
    agents: [],
    parentWorkspaceIds: [],
    group: "idle",
    lastActivityAt: 0,
    unreadMarkedAt: null,
    ...overrides,
  };
}

const current = { serverId: "local", workspaceId: "a" };

function badges(workspaces: DashWorkspace[]) {
  return findRelatedWorkspaces(workspaces, current).map((item) => [
    item.workspace.id,
    item.relations.map((relation) => relation.label),
  ]);
}

test("badges task IDs, #refs, prefixes and spawn direction; ignores labels and projects", () => {
  assert.deepEqual(
    badges([
      workspace("a", {
        name: "billing: CT-12 fix totals #45",
        labels: ["Q4"],
        parentWorkspaceIds: ["root"],
      }),
      workspace("root", { lastActivityAt: 0 }),
      workspace("child", { parentWorkspaceIds: ["a"], name: "CT-12 tests", lastActivityAt: 5 }),
      workspace("sibling", { parentWorkspaceIds: ["root"], lastActivityAt: 4 }),
      workspace("task", { branch: "ct-12-follow-up", lastActivityAt: 3 }),
      workspace("task-and-prefix", { name: "billing: CT-12 docs", lastActivityAt: 1 }),
      workspace("prefix", { name: "billing: refunds #45", lastActivityAt: 2 }),
      workspace("label", { labels: ["q4"], lastActivityAt: 1 }),
      workspace("unrelated"),
    ]),
    [
      ["root", ["parent"]],
      ["child", ["child", "CT-12"]],
      ["sibling", ["sibling"]],
      ["task-and-prefix", ["CT-12", "billing:"]],
      ["task", ["CT-12"]],
      ["prefix", ["#45", "billing:"]],
    ],
  );
});

test("badges a shared pull request across hosts and skips archiving workspaces", () => {
  const pullRequest = {
    number: 7,
    url: "https://github.com/o/r/pull/7",
    title: "Long title",
    state: "open" as const,
    isDraft: false,
    checks: "none" as const,
    checksCompleted: 0,
    checksTotal: 0,
    review: null,
    forge: "github",
  };
  assert.deepEqual(
    badges([
      workspace("a", { pullRequest }),
      workspace("b", { serverId: "remote", pullRequest }),
      workspace("c", { pullRequest, archivingAt: "2026-12-07T00:00:00Z" }),
    ]),
    [["b", ["PR #7"]]],
  );
});

test("answers nothing for an unknown workspace", () => {
  assert.deepEqual(findRelatedWorkspaces([workspace("b")], current), []);
});
