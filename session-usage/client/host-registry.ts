import type { PluginClientContext } from "@getpaseo/plugin/client";

/**
 * Plugin RPC reaches only the host an installation came from, and `getPaseoClient` offers no plugin
 * calls. The app evaluates this plugin once per connected host in one JavaScript realm, though, so
 * each installation leaves its own RPC function here and the open report calls all of them.
 */
export interface HostConnection { id: number; rpc: PluginClientContext["rpc"] }
interface Registry { nextId: number; connections: readonly HostConnection[]; listeners: Set<() => void> }

// Hosts may run different versions of this plugin; change the suffix if the shape changes.
const KEY = Symbol.for("paseo-plugin.session-usage.hosts.v1");
function registry(): Registry {
  const realm = globalThis as unknown as Record<symbol, Registry | undefined>;
  return realm[KEY] ??= { nextId: 1, connections: [], listeners: new Set() };
}
function replace(connections: readonly HostConnection[]): void {
  const shared = registry();
  shared.connections = connections;
  for (const listener of [...shared.listeners]) listener();
}

export function registerHostConnection(rpc: HostConnection["rpc"]): () => void {
  const connection = { id: registry().nextId++, rpc };
  replace([...registry().connections, connection]);
  return () => replace(registry().connections.filter((candidate) => candidate !== connection));
}
export const hostConnections = (): readonly HostConnection[] => registry().connections;
export function subscribeHostConnections(listener: () => void): () => void {
  const { listeners } = registry();
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
