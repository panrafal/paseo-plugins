import type { PluginClientContext } from "@getpaseo/plugin/client";

/** The GitHub page a workspace opens on: its pull request, or the repository without one. */
export interface GitHubPage {
  kind: "pull-request" | "repository";
  url: string;
  /** Short text for the header button and the tab. */
  label: string;
  title: string;
}

export const PAGE_ICONS: Record<GitHubPage["kind"], string> = {
  "pull-request": "GitPullRequest",
  repository: "FolderGit2",
};

/** The part of a daemon workspace descriptor this plugin reads. */
interface WorkspaceLike {
  id: string;
  /** Older hosts omit it for GitHub. */
  forge?: string;
  forgeWeb?: { host: string };
  archivingAt?: string | null;
  gitRuntime?: { currentBranch?: string | null; remoteUrl?: string | null } | null;
  githubRuntime?: {
    pullRequest?: { url: string; number?: number; title: string } | null;
    error?: { message: string } | null;
  } | null;
}

export interface GitHubPageStore {
  /** The same object until the page changes, so it can back `useSyncExternalStore`. */
  get(workspaceId: string): GitHubPage | null;
  entries(): ReadonlyMap<string, GitHubPage>;
  isLoaded(): boolean;
  subscribe(listener: () => void): () => void;
  stop(): void;
}

/** Splits a Git remote into host, web port and path, dropping any credentials in it. */
function parseRemote(remoteUrl: string): { host: string; port: string; path: string } | null {
  const remote = remoteUrl.trim();
  const url = /^(https?|ssh):\/\/(?:[^@/]*@)?([^:/]+)(:\d+)?\/(.+)$/i.exec(remote);
  const scp = url ? null : /^[^@/]+@([^:/]+):(.+)$/.exec(remote);
  const host = url?.[2] ?? scp?.[1];
  const path = (url?.[4] ?? scp?.[2])?.replace(/^\/+|\/+$/g, "").replace(/\.git$/i, "");
  if (!host || !path || !/^[^/\s?#]+\/[^/\s?#]+$/.test(path)) return null;
  // An SSH port says nothing about where the web server listens.
  const port = url && url[1]?.toLowerCase() !== "ssh" ? (url[3] ?? "") : "";
  return { host: host.toLowerCase(), port, path };
}

function readRepository(workspace: WorkspaceLike): GitHubPage | null {
  const remote = parseRemote(workspace.gitRuntime?.remoteUrl ?? "");
  if (!remote) return null;
  const isCloud = remote.host === "github.com" || remote.host === "ssh.github.com";
  // Without a forge from the host, only github.com itself is known to be GitHub.
  if (!workspace.forge && !isCloud) return null;
  const host = isCloud ? "github.com" : (workspace.forgeWeb?.host ?? remote.host);
  return {
    kind: "repository",
    url: `https://${host}${remote.port}/${remote.path}`,
    label: "GitHub",
    title: remote.path,
  };
}

function readPage(workspace: WorkspaceLike): GitHubPage | null {
  if (workspace.archivingAt || (workspace.forge && workspace.forge !== "github")) return null;
  const pullRequest = workspace.githubRuntime?.pullRequest;
  if (pullRequest && /^https?:\/\//i.test(pullRequest.url)) {
    return {
      kind: "pull-request",
      url: pullRequest.url,
      label: pullRequest.number === undefined ? "PR" : `#${pullRequest.number}`,
      title: pullRequest.title,
    };
  }
  return readRepository(workspace);
}

function isSame(a: GitHubPage | undefined, b: GitHubPage): boolean {
  return a?.url === b.url && a.label === b.label && a.title === b.title;
}

/** Follows the pull request and remote Paseo already detects for each workspace on the host. */
export function createGitHubPageStore(client: PluginClientContext): GitHubPageStore {
  const pages = new Map<string, GitHubPage>();
  const branches = new Map<string, string | null | undefined>();
  const listeners = new Set<() => void>();
  let loaded = false;
  let stopped = false;
  let release = () => {};

  function notify() {
    for (const listener of [...listeners]) listener();
  }

  /**
   * A host that has not read Git yet, or failed to ask GitHub, does not know that the pull request
   * is gone. Swapping the page then would throw away what the user was doing on it.
   */
  function isInconclusive(workspace: WorkspaceLike): boolean {
    if (workspace.archivingAt || !pages.has(workspace.id)) return false;
    const { gitRuntime, githubRuntime } = workspace;
    if (!gitRuntime && !githubRuntime) return true;
    return (
      Boolean(githubRuntime?.error) &&
      !githubRuntime?.pullRequest &&
      gitRuntime?.currentBranch === branches.get(workspace.id)
    );
  }

  function remove(workspaceId: string): boolean {
    branches.delete(workspaceId);
    return pages.delete(workspaceId);
  }

  function apply(workspace: WorkspaceLike): boolean {
    if (isInconclusive(workspace)) return false;
    const next = readPage(workspace);
    if (!next) return remove(workspace.id);
    branches.set(workspace.id, workspace.gitRuntime?.currentBranch);
    if (isSame(pages.get(workspace.id), next)) return false;
    pages.set(workspace.id, next);
    return true;
  }

  void client.paseo.workspaces
    .list({ subscribe: {} })
    .then(({ subscription }) => {
      if (stopped) {
        void subscription.release().catch(() => undefined);
        return;
      }
      const unsubscribe = subscription.subscribe({
        // Delivered now and again after every reconnect.
        snapshot({ entries }) {
          const present = new Set(entries.map((workspace) => workspace.id));
          for (const id of [...pages.keys()]) {
            if (!present.has(id)) remove(id);
          }
          for (const workspace of entries) apply(workspace);
          loaded = true;
          notify();
        },
        update(message) {
          if (message.type !== "workspace_update") return;
          const update = message.payload;
          const changed =
            update.kind === "remove" ? remove(update.id) : apply(update.workspace);
          if (changed) notify();
        },
      });
      release = () => {
        unsubscribe();
        void subscription.release().catch(() => undefined);
      };
    })
    .catch((error) => {
      console.error("[gh-summary] could not list workspaces", error);
      loaded = true;
      notify();
    });

  return {
    get: (workspaceId) => pages.get(workspaceId) ?? null,
    entries: () => pages,
    isLoaded: () => loaded,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    stop() {
      stopped = true;
      release();
      listeners.clear();
    },
  };
}
