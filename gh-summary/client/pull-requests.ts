import type { PluginClientContext } from "@getpaseo/plugin/client";

export interface PullRequest {
  url: string;
  number: number | null;
  title: string;
}

/** The part of a daemon workspace descriptor this plugin reads. */
interface WorkspaceLike {
  id: string;
  /** Older hosts omit it for GitHub. */
  forge?: string;
  archivingAt?: string | null;
  githubRuntime?: {
    pullRequest?: { url: string; number?: number; title: string } | null;
  } | null;
}

export interface PullRequestStore {
  /** The same object until the pull request changes, so it can back `useSyncExternalStore`. */
  get(workspaceId: string): PullRequest | null;
  entries(): ReadonlyMap<string, PullRequest>;
  isLoaded(): boolean;
  subscribe(listener: () => void): () => void;
  stop(): void;
}

function readPullRequest(workspace: WorkspaceLike): PullRequest | null {
  if (workspace.archivingAt || (workspace.forge && workspace.forge !== "github")) return null;
  const pullRequest = workspace.githubRuntime?.pullRequest;
  if (!pullRequest || !/^https?:\/\//i.test(pullRequest.url)) return null;
  return {
    url: pullRequest.url,
    number: pullRequest.number ?? null,
    title: pullRequest.title,
  };
}

function isSame(a: PullRequest | undefined, b: PullRequest): boolean {
  return a?.url === b.url && a.number === b.number && a.title === b.title;
}

/** Follows the pull request Paseo already detects for each workspace on the plugin's host. */
export function createPullRequestStore(client: PluginClientContext): PullRequestStore {
  const pullRequests = new Map<string, PullRequest>();
  const listeners = new Set<() => void>();
  let loaded = false;
  let stopped = false;
  let release = () => {};

  function notify() {
    for (const listener of [...listeners]) listener();
  }

  function apply(workspace: WorkspaceLike): boolean {
    const next = readPullRequest(workspace);
    if (!next) return pullRequests.delete(workspace.id);
    if (isSame(pullRequests.get(workspace.id), next)) return false;
    pullRequests.set(workspace.id, next);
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
          for (const id of [...pullRequests.keys()]) {
            if (!present.has(id)) pullRequests.delete(id);
          }
          for (const workspace of entries) apply(workspace);
          loaded = true;
          notify();
        },
        update(message) {
          if (message.type !== "workspace_update") return;
          const update = message.payload;
          const changed =
            update.kind === "remove" ? pullRequests.delete(update.id) : apply(update.workspace);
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
    get: (workspaceId) => pullRequests.get(workspaceId) ?? null,
    entries: () => pullRequests,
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
