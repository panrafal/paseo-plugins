import { usePaseo } from "@getpaseo/plugin/client";
import { useMemo } from "react";
import { buildDashModel } from "../shared/model";
import { findRelatedWorkspaces, type RelatedWorkspace } from "../shared/related";
import { useDashHosts } from "./hosts";
import { useDashDirectories } from "./use-directory";

const NO_UNREAD_MARKS: Readonly<Record<string, string>> = {};

export interface RelatedState {
  items: readonly RelatedWorkspace[];
  multiHost: boolean;
  /** True until every online host has seeded its directory. */
  loading: boolean;
}

/**
 * Workspaces related to `workspaceId` on `host`, across every configured host, live. Each pill
 * keeps its own directory mirrors, the way each dash surface does; a composer shows one pill per
 * visible agent tab, so that is one or two mirrors per host.
 */
export function useRelatedWorkspaces(
  host: { id: string; label: string },
  workspaceId: string,
): RelatedState {
  const paseo = usePaseo();
  const hosts = useDashHosts(host);
  const own = useMemo(() => ({ id: host.id, api: paseo }), [host.id, paseo]);
  const directories = useDashDirectories(hosts, own);

  return useMemo(() => {
    const model = buildDashModel({
      hosts: directories.hosts.map((entry) => ({
        serverId: entry.serverId,
        hostLabel: entry.label,
        workspaces: entry.workspaces.values(),
        agents: entry.agents.values(),
      })),
      unreadMarks: NO_UNREAD_MARKS,
    });
    const workspaces = model.groups.flatMap((group) => group.workspaces);
    const items = findRelatedWorkspaces(workspaces, { serverId: host.id, workspaceId });
    const serverIds = new Set(items.map((item) => item.workspace.serverId));
    serverIds.add(host.id);
    return {
      items,
      multiHost: serverIds.size > 1,
      loading: directories.hosts.some((entry) => entry.status === "loading"),
    };
  }, [directories, host.id, workspaceId]);
}
