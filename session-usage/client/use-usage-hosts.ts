import * as pluginClient from "@getpaseo/plugin/client";
import { useRpc } from "@getpaseo/plugin/client";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useSyncExternalStore } from "react";
import { identifyHost, listAllowances, listUsage } from "../shared/contracts";
import { mergeHostSessions, type HostUsage } from "../shared/hosts";
import type { Snapshot } from "../shared/schema";
import { hostConnections, subscribeHostConnections } from "./host-registry";
import { allowanceQuery } from "./use-allowances";

interface HostSummary { readonly serverId: string; readonly label: string; readonly status: string }
// Older apps have no `useHosts`. Capturing it once keeps the hook call unconditional.
const useHostSummaries = (pluginClient as { useHosts?: () => readonly HostSummary[] }).useHosts ?? (() => NO_HOSTS);
const NO_HOSTS: readonly HostSummary[] = [];

interface HostApi {
  id: string;
  label: string;
  usage(input: { refresh: boolean; revision?: string }): Promise<Snapshot>;
  allowances(input: { refresh: boolean }): Promise<NonNullable<HostUsage["allowances"]>>;
}
export interface HostReport extends HostUsage { snapshot: Snapshot | undefined; pending: boolean; failed: boolean }
/** A configured host whose usage is not in the report. */
export interface AbsentHost { id: string; label: string; reason: string }

/** The previous array while its items are the same, so derived data is not rebuilt on every render. */
function useStable<Item>(items: Item[]): Item[] {
  const ref = useRef(items);
  if (ref.current.length !== items.length || items.some((item, index) => item !== ref.current[index])) ref.current = items;
  return ref.current;
}

/** Usage and allowances of the surface's own host and of every other connected host running this plugin. */
export function useUsageHosts(own: { id: string; label: string }) {
  const queryClient = useQueryClient();
  const usage = useRpc(listUsage);
  const allowances = useRpc(listAllowances);
  const summaries = useHostSummaries();
  const connections = useSyncExternalStore(subscribeHostConnections, hostConnections, hostConnections);
  const identities = useQueries({ queries: connections.map(({ id, rpc }) => ({
    queryKey: ["session-usage-host", id], queryFn: () => rpc(identifyHost, {}), staleTime: Infinity,
    refetchInterval: (query: { state: { data?: unknown } }) => query.state.data ? false as const : 30_000,
  })) });

  const others = new Map<string, HostApi>();
  connections.forEach(({ rpc }, index) => {
    const id = identities[index]?.data?.serverId;
    if (!id || id === own.id) return;
    others.set(id, { id, label: summaries.find((host) => host.serverId === id)?.label ?? id, usage: (input) => rpc(listUsage, input), allowances: (input) => rpc(listAllowances, input) });
  });
  // The surface's host leads; the rest keep a stable order.
  const hosts: HostApi[] = [{ ...own, usage, allowances }, ...[...others.values()].sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id))];

  const usageKey = (id: string) => ["session-usage", id];
  const snapshots = useQueries({ queries: hosts.map((host) => ({
    queryKey: usageKey(host.id),
    // The host omits sessions when they match the revision already shown.
    queryFn: async (): Promise<Snapshot> => {
      const previous = queryClient.getQueryData<Snapshot>(usageKey(host.id));
      const next = await host.usage({ refresh: false, revision: previous?.revision || undefined });
      if (!next.unchanged) return next;
      return previous ? { ...next, sessions: previous.sessions, unchanged: false } : host.usage({ refresh: false });
    },
    refetchInterval: (query: { state: { data?: Snapshot } }) => query.state.data?.scanning ? 2000 : 30_000,
  })) });
  const limits = useQueries({ queries: hosts.map((host) => allowanceQuery(host.id, host.allowances)) });

  const reports: HostReport[] = hosts.map(({ id, label }, index) => {
    const query = snapshots[index];
    return { id, label, snapshot: query?.data, sessions: query?.data?.sessions ?? NO_SESSIONS, allowances: limits[index]?.data, pending: query?.isPending ?? true, failed: query?.isError ?? false };
  });
  const inputs = useStable(reports.flatMap(({ id, label, sessions }) => [id, label, sessions]));
  const sessions = useMemo(() => mergeHostSessions(reports), [inputs]);

  const identifying = identities.some((identity) => identity.isPending);
  const absent: AbsentHost[] = summaries.filter((host) => !hosts.some(({ id }) => id === host.serverId)).map((host) => ({
    id: host.serverId, label: host.label,
    reason: host.status === "connecting" || (host.status === "online" && identifying) ? "connecting" : host.status !== "online" ? "offline" : "Session usage is missing or needs an update there",
  }));

  /** Rescans every host. Returns the labels of those that failed. */
  async function refresh(): Promise<string[]> {
    const results = await Promise.allSettled(hosts.map(async (host, index) => {
      const [, fresh] = await Promise.all([host.usage({ refresh: true, revision: snapshots[index]?.data?.revision || undefined }), host.allowances({ refresh: true })]);
      queryClient.setQueryData(allowanceQuery(host.id, host.allowances).queryKey, fresh);
      await snapshots[index]?.refetch();
    }));
    return hosts.filter((_, index) => results[index].status === "rejected").map((host) => host.label);
  }
  return { reports, sessions, absent, refresh, fetching: snapshots.some((query) => query.isFetching) };
}
const NO_SESSIONS: Snapshot["sessions"] = [];
