import type { PluginClientContext } from "@getpaseo/plugin/client";
import { OPEN_SCREEN_ID, OpenWorkspaceScreen } from "./client/open-screen";
import { RelatedPill } from "./client/pill";

export default function contribute(client: PluginClientContext) {
  const removers = [
    client.addScreen({ id: OPEN_SCREEN_ID, title: "Related workspace", Component: OpenWorkspaceScreen }),
    client.addComposerPillItem({ id: "related", title: "Related workspaces", Component: RelatedPill }),
  ];
  return () => {
    for (const remove of removers) void remove();
  };
}
