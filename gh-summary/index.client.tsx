import type { PluginClientContext } from "@getpaseo/plugin/client";
import { contributeHeaderButtons } from "./client/header-buttons";
import { openInSplit, openPage, PANEL_ID } from "./client/open";
import { createGitHubPanel } from "./client/panel";
import { createGitHubPageStore } from "./client/pages";

export default function contribute(client: PluginClientContext) {
  const store = createGitHubPageStore(client);
  const removers = [
    client.addWorkspacePanel({
      id: PANEL_ID,
      title: "GitHub",
      icon: "GitPullRequest",
      locations: ["explorer", "workspace"],
      minWidth: 480,
      Component: createGitHubPanel(store),
    }),
    client.addCommandCenterItem({
      id: "open-pull-request",
      title: "Open GitHub page",
      icon: "GitPullRequest",
      keywords: ["github", "pr", "pull request", "repository", "overview"],
      context: "workspace",
      onSelect: ({ workspace, workspaceLayout }) =>
        openPage(workspaceLayout, store.get(workspace.id)),
    }),
    client.addCommandCenterItem({
      id: "open-pull-request-split",
      title: "Open GitHub page in split",
      icon: "Columns2",
      keywords: ["github", "pr", "pull request", "repository", "split"],
      context: "workspace",
      onSelect: ({ workspaceLayout }) => openInSplit(workspaceLayout),
    }),
    contributeHeaderButtons(client, store),
  ];
  return () => {
    for (const remove of removers.reverse()) remove();
    store.stop();
  };
}
