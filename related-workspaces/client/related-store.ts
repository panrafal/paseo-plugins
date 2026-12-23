import { useSyncExternalStore } from "react";
import type { RelatedWorkspace } from "../shared/related";

/**
 * Hands the pill's latest list to its popover. The popover renders in another tree, so it cannot
 * read the pill's state; it subscribes to the store the pill writes on every render.
 */

export interface RelatedSnapshot {
  items: readonly RelatedWorkspace[];
  /** True when the workspaces come from more than one host, so rows name their host. */
  multiHost: boolean;
  loading: boolean;
}

export interface RelatedStore {
  get(): RelatedSnapshot;
  set(snapshot: RelatedSnapshot): void;
  subscribe(listener: () => void): () => void;
}

export function createRelatedStore(): RelatedStore {
  let snapshot: RelatedSnapshot = { items: [], multiHost: false, loading: true };
  const listeners = new Set<() => void>();
  return {
    get: () => snapshot,
    set(next) {
      if (
        next.items === snapshot.items &&
        next.multiHost === snapshot.multiHost &&
        next.loading === snapshot.loading
      ) {
        return;
      }
      snapshot = next;
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useRelatedSnapshot(store: RelatedStore): RelatedSnapshot {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
