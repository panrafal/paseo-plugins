import type { PluginClientContext } from "@getpaseo/plugin/client";
import { registerHostConnection } from "./client/host-registry";
import { UsageFooter } from "./client/usage-footer";
import { UsageSurface } from "./client/usage-surface";

export default function contribute(client: PluginClientContext) {
  const removers = [
    registerHostConnection(client.rpc),
    client.addSurface("session-usage", UsageSurface),
    client.addSidebarItem({ id: "session-usage", title: "Session usage", icon: "ChartColumn", surface: "session-usage" }),
    client.addCommandCenterItem({ id: "open-session-usage", title: "Open session usage", icon: "ChartColumn", context: "global", keywords: ["tokens", "cost", "statistics", "claude", "codex", "providers", "analytics"], onSelect({ openSurface }) { openSurface("session-usage"); } }),
  ];
  if (client.addSidebarFooterItem) {
    removers.push(client.addSidebarFooterItem({ id: "allowance-pace", title: "Session usage bars", Component: UsageFooter }));
  }
  return () => { for (const remove of removers) void remove(); };
}
