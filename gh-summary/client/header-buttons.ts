import type { PluginButtonRegistration, PluginClientContext } from "@getpaseo/plugin/client";
import { openBesideFocusedPane } from "./open";
import type { PullRequest, PullRequestStore } from "./pull-requests";

function label(pullRequest: PullRequest): string {
  return pullRequest.number === null ? "PR" : `#${pullRequest.number}`;
}

/** Keeps a header button on every workspace that has a pull request. */
export function contributeHeaderButtons(
  client: PluginClientContext,
  store: PullRequestStore,
): () => void {
  const buttons = new Map<string, { shown: PullRequest; button: PluginButtonRegistration }>();

  function sync() {
    const pullRequests = store.entries();
    for (const [workspaceId, { button }] of buttons) {
      if (pullRequests.has(workspaceId)) continue;
      button.remove();
      buttons.delete(workspaceId);
    }
    for (const [workspaceId, pullRequest] of pullRequests) {
      const existing = buttons.get(workspaceId);
      if (existing?.shown === pullRequest) continue;
      const text = { title: `GitHub: ${pullRequest.title}`, label: label(pullRequest) };
      if (existing) {
        existing.button.update(text);
        existing.shown = pullRequest;
        continue;
      }
      const button = client.addHeaderButton({
        id: "pull-request",
        workspaceId,
        button: {
          ...text,
          icon: "GitPullRequest",
          behavior: {
            kind: "action",
            onPress: () => openBesideFocusedPane(client.workspaceLayout(workspaceId)),
          },
        },
      });
      buttons.set(workspaceId, { shown: pullRequest, button });
    }
  }

  const unsubscribe = store.subscribe(sync);
  sync();
  return () => {
    unsubscribe();
    for (const { button } of buttons.values()) button.remove();
    buttons.clear();
  };
}
