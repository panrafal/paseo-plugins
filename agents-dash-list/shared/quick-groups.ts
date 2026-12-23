// Kept identical in agents-dash-list/shared and related-workspaces/shared; change both.
import { type DashWorkspace, dashWorkspaceKey, labelKey } from "./model";

/**
 * Quick groups: sets of workspaces that probably belong together, for the dash's quick-filter
 * panel. A workspace can sit in any number of groups, a group can span projects and hosts, and a
 * group is only offered when it holds at least two workspaces — except projects, which are always
 * offered so the panel doubles as a project switcher.
 *
 * Sections come strongest signal first: workspaces one spawned from another, then workspaces that
 * share a pull request or a task-like token, then labels, then projects. Groups inside a section
 * are sorted A to Z. Groups the user pinned are repeated in a "Pinned" section above them all.
 * Pure, so both runtimes and tests can import it.
 */

export const QUICK_GROUP_KINDS = ["family", "shared", "label", "project"] as const;

export type QuickGroupKind = (typeof QUICK_GROUP_KINDS)[number];

export type QuickGroupSectionKind = "pinned" | QuickGroupKind;

export const QUICK_GROUP_SECTION_LABELS: Record<QuickGroupSectionKind, string> = {
  pinned: "Pinned",
  family: "Spawned together",
  shared: "Same task or PR",
  label: "Labels",
  project: "Projects",
};

export interface QuickGroup {
  /** Stable across renders while the group's defining value stays the same. */
  id: string;
  kind: QuickGroupKind;
  label: string;
  /** Lucide icon drawn before the label. */
  icon: string;
  /** `dashWorkspaceKey`s of the members. */
  keys: ReadonlySet<string>;
}

export interface QuickGroupSection {
  kind: QuickGroupSectionKind;
  groups: readonly QuickGroup[];
}

/**
 * Conventional-commit types say what kind of change it is, not what it is about, so a bare
 * `fix:` prefix would lump unrelated work together. `fix(billing):` still groups by `billing`.
 */
const GENERIC_PREFIXES = new Set([
  "build",
  "chore",
  "ci",
  "docs",
  "feat",
  "feature",
  "fix",
  "hotfix",
  "perf",
  "refactor",
  "revert",
  "style",
  "test",
  "tests",
  "wip",
]);

/** `CT-123`, `ABC-42`, `proj-7` (branches are often lowercased). */
const TASK_ID_PATTERN = /(?:^|[^A-Za-z0-9])([A-Za-z][A-Za-z0-9]{1,9})-(\d{1,7})(?![A-Za-z0-9])/g;
const TASK_ID_ONLY = /^[A-Za-z][A-Za-z0-9]{1,9}-\d{1,7}$/;
/** `#123`; `&#123;` entities are skipped. */
const HASH_REF_PATTERN = /(?:^|[^A-Za-z0-9&])#(\d{1,7})(?![A-Za-z0-9])/g;
/** `billing: ...`, `fix(billing): ...` at the start of a name or title. */
const COLON_PREFIX_PATTERN = /^\s*([A-Za-z0-9][\w.-]{0,30})(?:\(([\w./-]{1,30})\))?!?:\s/;

interface Token {
  id: string;
  label: string;
  icon: string;
}

/** Everything a workspace's own text suggests it is about. */
export function workspaceTokens(workspace: DashWorkspace): Token[] {
  const tokens = new Map<string, Token>();
  const texts = [workspace.name, workspace.branch ?? "", workspace.pullRequest?.title ?? ""];
  for (const text of texts) {
    for (const match of text.matchAll(TASK_ID_PATTERN)) {
      const id = `${match[1]}-${match[2]}`.toUpperCase();
      tokens.set(`task:${id}`, { id: `task:${id}`, label: id, icon: "Hash" });
    }
    // A bare number only means something inside one repository (by name, as projects are).
    for (const match of text.matchAll(HASH_REF_PATTERN)) {
      const id = `task:${projectKey(workspace)}#${match[1]}`;
      tokens.set(id, { id, label: `#${match[1]} · ${workspace.projectName}`, icon: "Hash" });
    }
  }
  // Only the name the row shows: a `feat(auth):` buried in a pull request title would group
  // workspaces with nothing visibly in common.
  const match = COLON_PREFIX_PATTERN.exec(workspace.name);
  if (match) {
    const scope = match[2] ?? (GENERIC_PREFIXES.has(match[1]!.toLowerCase()) ? null : match[1]);
    // `CT-123: ...` is a task ID, already collected above.
    if (scope && !TASK_ID_ONLY.test(scope)) {
      const key = scope.toLowerCase();
      tokens.set(`prefix:${key}`, { id: `prefix:${key}`, label: `${scope}:`, icon: "Tag" });
    }
  }
  return [...tokens.values()];
}

/** Minimal union-find over workspace keys. */
class Components {
  private readonly parent = new Map<string, string>();

  find(key: string): string {
    let root = key;
    while (true) {
      const next = this.parent.get(root);
      if (next === undefined || next === root) break;
      root = next;
    }
    // Path compression.
    let current = key;
    while (current !== root) {
      const next = this.parent.get(current)!;
      this.parent.set(current, root);
      current = next;
    }
    if (!this.parent.has(root)) this.parent.set(root, root);
    return root;
  }

  union(a: string, b: string): void {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA !== rootB) this.parent.set(rootB, rootA);
  }
}

function sortByLabel(groups: QuickGroup[]): QuickGroup[] {
  return groups.sort(
    (a, b) =>
      a.label.localeCompare(b.label, undefined, { sensitivity: "base" }) ||
      a.id.localeCompare(b.id),
  );
}

function sameMembers(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const key of a) if (!b.has(key)) return false;
  return true;
}

/**
 * Workspaces linked by an agent whose parent agent runs in another workspace. Links whose other
 * end is not in `workspaces` (filtered out, archived) still join the workspaces on either side of
 * it, so a child and grandchild stay together when the middle one is hidden.
 */
function familyGroups(workspaces: readonly DashWorkspace[]): QuickGroup[] {
  const components = new Components();
  for (const workspace of workspaces) {
    const key = dashWorkspaceKey(workspace);
    for (const parentId of workspace.parentWorkspaceIds) {
      components.union(`${workspace.serverId}/${parentId}`, key);
    }
  }
  const byRoot = new Map<string, DashWorkspace[]>();
  for (const workspace of workspaces) {
    const key = dashWorkspaceKey(workspace);
    const root = components.find(key);
    const members = byRoot.get(root) ?? [];
    members.push(workspace);
    byRoot.set(root, members);
  }
  const groups: QuickGroup[] = [];
  for (const members of byRoot.values()) {
    if (members.length < 2) continue;
    // Sorted so the name and id do not depend on the feed's order, which shifts with every
    // status change; a stored or active group must keep its id.
    members.sort((a, b) => dashWorkspaceKey(a).localeCompare(dashWorkspaceKey(b)));
    // Named after the root workspace, or, when it is hidden, a member whose parent is hidden.
    const keys = new Set(members.map(dashWorkspaceKey));
    const head =
      members.find((member) => member.parentWorkspaceIds.length === 0) ??
      members.find(
        (member) => !member.parentWorkspaceIds.some((id) => keys.has(`${member.serverId}/${id}`)),
      ) ??
      members[0]!;
    groups.push({
      id: `family:${dashWorkspaceKey(head)}`,
      kind: "family",
      label: `${head.name} +${members.length - 1}`,
      icon: "GitFork",
      keys,
    });
  }
  return sortByLabel(groups);
}

function tokenRank(id: string): number {
  if (id.startsWith("pr:")) return 0;
  if (id.startsWith("task:")) return id.includes("#") ? 2 : 1;
  return 3;
}

function sharedGroups(
  workspaces: readonly DashWorkspace[],
  earlier: readonly QuickGroup[],
): QuickGroup[] {
  const buckets = new Map<string, { token: Token; keys: Set<string> }>();
  const add = (token: Token, key: string) => {
    const bucket = buckets.get(token.id) ?? { token, keys: new Set<string>() };
    bucket.keys.add(key);
    buckets.set(token.id, bucket);
  };
  for (const workspace of workspaces) {
    const key = dashWorkspaceKey(workspace);
    const pullRequest = workspace.pullRequest;
    if (pullRequest) {
      const id = `pr:${pullRequest.url.trim().toLowerCase().replace(/\/+$/, "")}`;
      const number = pullRequest.number !== null ? `PR #${pullRequest.number}` : "PR";
      const label = `${number} · ${pullRequest.title || workspace.projectName}`;
      add({ id, label, icon: "GitPullRequest" }, key);
    }
    for (const token of workspaceTokens(workspace)) add(token, key);
  }
  const groups: QuickGroup[] = [];
  // Strongest token first, so when two tokens pick out the same workspaces the task ID or PR
  // names the group rather than a `test:`-style prefix that happens to coincide.
  const ranked = [...buckets.values()].sort(
    (a, b) => tokenRank(a.token.id) - tokenRank(b.token.id) || a.token.id.localeCompare(b.token.id),
  );
  for (const { token, keys } of ranked) {
    if (keys.size < 2) continue;
    // The same workspaces under another name add nothing but a second row to scan.
    if ([...earlier, ...groups].some((group) => sameMembers(group.keys, keys))) continue;
    groups.push({ id: token.id, kind: "shared", label: token.label, icon: token.icon, keys });
  }
  return sortByLabel(groups);
}

function labelGroups(workspaces: readonly DashWorkspace[]): QuickGroup[] {
  const buckets = new Map<string, { name: string; keys: Set<string> }>();
  for (const workspace of workspaces) {
    for (const name of workspace.labels) {
      const key = labelKey(name);
      if (!key) continue;
      const bucket = buckets.get(key) ?? {
        name: name.replace(/\s+/g, " ").trim(),
        keys: new Set<string>(),
      };
      bucket.keys.add(dashWorkspaceKey(workspace));
      buckets.set(key, bucket);
    }
  }
  const groups: QuickGroup[] = [];
  for (const [key, { name, keys }] of buckets) {
    if (keys.size < 2) continue;
    groups.push({ id: `label:${key}`, kind: "label", label: name, icon: "Tag", keys });
  }
  return sortByLabel(groups);
}

/** Projects match by name, so one repository checked out on several hosts is one group. */
function projectKey(workspace: Pick<DashWorkspace, "projectName">): string {
  return workspace.projectName.replace(/\s+/g, " ").trim().toLowerCase();
}

function projectGroups(workspaces: readonly DashWorkspace[]): QuickGroup[] {
  const buckets = new Map<string, { name: string; keys: Set<string> }>();
  for (const workspace of workspaces) {
    const key = projectKey(workspace);
    const bucket = buckets.get(key) ?? { name: workspace.projectName, keys: new Set<string>() };
    bucket.keys.add(dashWorkspaceKey(workspace));
    buckets.set(key, bucket);
  }
  const groups: QuickGroup[] = [];
  for (const [key, { name, keys }] of buckets) {
    groups.push({ id: `project:${key}`, kind: "project", label: name, icon: "FolderGit2", keys });
  }
  return sortByLabel(groups);
}

/**
 * Every quick group among `workspaces`, by section; empty sections are left out. Pinned groups
 * that exist among them are copied, A to Z, into a leading "Pinned" section; a pin whose group the
 * filters dissolved simply does not show.
 */
export function buildQuickGroups(
  workspaces: readonly DashWorkspace[],
  pinnedIds: ReadonlySet<string> = new Set(),
): QuickGroupSection[] {
  const family = familyGroups(workspaces);
  const sections: QuickGroupSection[] = [
    { kind: "family", groups: family },
    { kind: "shared", groups: sharedGroups(workspaces, family) },
    { kind: "label", groups: labelGroups(workspaces) },
    { kind: "project", groups: projectGroups(workspaces) },
  ];
  const pinned = sortByLabel(
    sections.flatMap((section) => section.groups.filter((group) => pinnedIds.has(group.id))),
  );
  return [{ kind: "pinned" as const, groups: pinned }, ...sections].filter(
    (section) => section.groups.length > 0,
  );
}

/** The group with `id`, wherever it is listed, or null. */
export function findQuickGroup(
  sections: readonly QuickGroupSection[],
  id: string | null,
): QuickGroup | null {
  if (id === null) return null;
  for (const section of sections) {
    const found = section.groups.find((group) => group.id === id);
    if (found) return found;
  }
  return null;
}
