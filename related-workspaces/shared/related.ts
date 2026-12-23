import { type DashWorkspace, dashWorkspaceKey } from "./model";
import { buildQuickGroups, workspaceTokens } from "./quick-groups";

/**
 * Workspaces related to one workspace, by the agents dash's quick-group rules: spawned from one
 * another, or sharing a pull request, a task ID, a `#123` reference or a name prefix. Labels and
 * projects are left out: they are broad buckets, not a sign the work belongs together.
 *
 * Unlike the dash, every shared token is reported, not only the strongest one, so each row can
 * badge exactly what links it.
 *
 * `shared/model.ts` and `shared/quick-groups.ts` are copies of the agents-dash-list files of the
 * same name, so both plugins group alike; change them in both places.
 */

export type RelationKind = "parent" | "child" | "sibling" | "family" | "pr" | "task" | "ref" | "prefix";

export interface Relation {
  id: string;
  kind: RelationKind;
  /** Badge text: `parent`, `child`, `PR #12`, `CT-123`, `#45`, `billing:`. */
  label: string;
  icon: string;
}

export interface RelatedWorkspace {
  workspace: DashWorkspace;
  /** Why it is related, strongest first. */
  relations: readonly Relation[];
}

const KIND_RANK: Record<RelationKind, number> = {
  parent: 0,
  child: 1,
  sibling: 2,
  family: 3,
  pr: 4,
  task: 5,
  ref: 6,
  prefix: 7,
};

const FAMILY_ICON = "GitFork";

/** Every token the dash's "Same task or PR" groups would file this workspace under. */
function sharedTokens(workspace: DashWorkspace): Relation[] {
  const relations: Relation[] = [];
  const pullRequest = workspace.pullRequest;
  if (pullRequest) {
    relations.push({
      id: `pr:${pullRequest.url.trim().toLowerCase().replace(/\/+$/, "")}`,
      kind: "pr",
      label: pullRequest.number !== null ? `PR #${pullRequest.number}` : "PR",
      icon: "GitPullRequest",
    });
  }
  for (const token of workspaceTokens(workspace)) {
    if (token.id.startsWith("prefix:")) {
      relations.push({ ...token, kind: "prefix" });
    } else if (token.id.includes("#")) {
      // `#45 · project`: the project is the row's own meta line already.
      relations.push({ ...token, kind: "ref", label: token.label.split(" · ")[0]! });
    } else {
      relations.push({ ...token, kind: "task" });
    }
  }
  return relations;
}

/** How `other` sits in `current`'s spawn tree; both are known to share a family group. */
function familyRelation(current: DashWorkspace, other: DashWorkspace): Relation {
  const id = `family:${dashWorkspaceKey(other)}`;
  if (current.serverId === other.serverId) {
    if (current.parentWorkspaceIds.includes(other.id)) {
      return { id, kind: "parent", label: "parent", icon: FAMILY_ICON };
    }
    if (other.parentWorkspaceIds.includes(current.id)) {
      return { id, kind: "child", label: "child", icon: FAMILY_ICON };
    }
    if (current.parentWorkspaceIds.some((parent) => other.parentWorkspaceIds.includes(parent))) {
      return { id, kind: "sibling", label: "sibling", icon: FAMILY_ICON };
    }
  }
  return { id, kind: "family", label: "same spawn tree", icon: FAMILY_ICON };
}

/**
 * Every workspace related to `current`: strongest link first (parent, child, sibling, spawn tree,
 * PR, task ID, `#123`, prefix), then the most links, then the newest activity. Workspaces on their way to the
 * archive are skipped; `current` itself is never listed.
 */
export function findRelatedWorkspaces(
  workspaces: readonly DashWorkspace[],
  current: { serverId: string; workspaceId: string },
): RelatedWorkspace[] {
  const currentKey = `${current.serverId}/${current.workspaceId}`;
  const live = workspaces.filter(
    (workspace) => !workspace.archivingAt || dashWorkspaceKey(workspace) === currentKey,
  );
  const self = live.find((workspace) => dashWorkspaceKey(workspace) === currentKey);
  if (!self) return [];

  const relationsByKey = new Map<string, Relation[]>();
  const add = (key: string, relation: Relation) => {
    const list = relationsByKey.get(key) ?? [];
    if (!list.some((existing) => existing.id === relation.id)) list.push(relation);
    relationsByKey.set(key, list);
  };

  const byKey = new Map(live.map((workspace) => [dashWorkspaceKey(workspace), workspace]));
  for (const section of buildQuickGroups(live)) {
    if (section.kind !== "family") continue;
    for (const group of section.groups) {
      if (!group.keys.has(currentKey)) continue;
      for (const key of group.keys) {
        const other = byKey.get(key);
        if (other && key !== currentKey) add(key, familyRelation(self, other));
      }
    }
  }

  const ownTokens = new Map(sharedTokens(self).map((relation) => [relation.id, relation]));
  if (ownTokens.size > 0) {
    for (const workspace of live) {
      const key = dashWorkspaceKey(workspace);
      if (key === currentKey) continue;
      for (const relation of sharedTokens(workspace)) {
        const own = ownTokens.get(relation.id);
        if (own) add(key, own);
      }
    }
  }

  const related: RelatedWorkspace[] = [];
  for (const [key, relations] of relationsByKey) {
    const workspace = byKey.get(key);
    if (!workspace) continue;
    relations.sort(
      (a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.label.localeCompare(b.label),
    );
    related.push({ workspace, relations });
  }
  // Strongest link first, then the most links, and only then the newest activity.
  const strongest = (item: RelatedWorkspace) => KIND_RANK[item.relations[0]!.kind];
  return related.sort(
    (a, b) =>
      strongest(a) - strongest(b) ||
      b.relations.length - a.relations.length ||
      b.workspace.lastActivityAt - a.workspace.lastActivityAt ||
      dashWorkspaceKey(a.workspace).localeCompare(dashWorkspaceKey(b.workspace)),
  );
}
