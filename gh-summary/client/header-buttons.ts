import type { PluginButtonRegistration, PluginClientContext } from "@getpaseo/plugin/client";
import { openPage } from "./open";
import { type GitHubPage, type GitHubPageStore, PAGE_ICONS } from "./pages";

/** Keeps a header button on every workspace with a pull request or a GitHub remote. */
export function contributeHeaderButtons(
  client: PluginClientContext,
  store: GitHubPageStore,
): () => void {
  const buttons = new Map<string, { shown: GitHubPage; button: PluginButtonRegistration }>();

  function sync() {
    const pages = store.entries();
    for (const [workspaceId, { button }] of buttons) {
      if (pages.has(workspaceId)) continue;
      button.remove();
      buttons.delete(workspaceId);
    }
    for (const [workspaceId, page] of pages) {
      const existing = buttons.get(workspaceId);
      if (existing?.shown === page) continue;
      const presentation = {
        title: `GitHub: ${page.title}`,
        label: page.label,
        icon: PAGE_ICONS[page.kind],
      };
      if (existing) {
        existing.button.update(presentation);
        existing.shown = page;
        continue;
      }
      const button = client.addHeaderButton({
        id: "pull-request",
        workspaceId,
        button: {
          ...presentation,
          behavior: {
            kind: "action",
            onPress: () => openPage(client.workspaceLayout(workspaceId), store.get(workspaceId)),
          },
        },
      });
      buttons.set(workspaceId, { shown: page, button });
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
