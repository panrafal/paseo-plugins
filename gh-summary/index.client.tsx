import type { PluginClientContext } from "@getpaseo/plugin/client";
import { contributeHeaderButtons } from "./client/header-buttons";
import { openBesideFocusedPane, openInSidebar, PANEL_ID } from "./client/open";
import { createPullRequestPanel } from "./client/panel";
import { createPullRequestStore } from "./client/pull-requests";

export default function contribute(client: PluginClientContext) {
  const store = createPullRequestStore(client);
  const removers = [
    client.addWorkspacePanel({
      id: PANEL_ID,
      title: "GitHub PR",
      icon: "GitPullRequest",
      locations: ["workspace", "explorer"],
      minWidth: 480,
      Component: createPullRequestPanel(store),
    }),
    client.addCommandCenterItem({
      id: "open-pull-request",
      title: "Open GitHub pull request",
      icon: "GitPullRequest",
      keywords: ["github", "pr", "pull request", "overview"],
      context: "workspace",
      onSelect: ({ workspaceLayout }) => openBesideFocusedPane(workspaceLayout),
    }),
    client.addCommandCenterItem({
      id: "open-pull-request-sidebar",
      title: "Open GitHub pull request in sidebar",
      icon: "PanelRight",
      keywords: ["github", "pr", "pull request", "explorer"],
      context: "workspace",
      onSelect: ({ workspaceLayout }) => openInSidebar(workspaceLayout),
    }),
    contributeHeaderButtons(client, store),
  ];
  return () => {
    for (const remove of removers.reverse()) remove();
    store.stop();
  };
}
