import {
  openExternalUrl,
  type PluginTabPlacement,
  type PluginWorkspaceLayout,
} from "@getpaseo/plugin/client";
import type { GitHubPage } from "./pages";
import { canEmbed } from "./web";

export const PANEL_ID = "pull-request";

function isInMainPane(layout: PluginWorkspaceLayout, tabId: string): boolean {
  const { tabs, panes } = layout.get();
  const paneId = tabs.find((tab) => tab.id === tabId)?.paneId;
  return panes.some((pane) => pane.id === paneId && pane.kind === "main");
}

/** Opens the panel in the Explorer sidebar, or reveals it in the pane the user moved it to. */
export function openPanel(layout: PluginWorkspaceLayout): void {
  const { tabId } = layout.open({ panelId: PANEL_ID }, { placement: { type: "explorer" } });
  if (!isInMainPane(layout, tabId)) layout.explorer.show();
}

/**
 * Opens the page where it can be shown: the panel in the desktop app, the system browser anywhere
 * else, where the panel could only say that GitHub cannot be embedded.
 */
export function openPage(layout: PluginWorkspaceLayout, page: GitHubPage | null): void {
  if (page && !canEmbed()) {
    void openExternalUrl(page.url);
    return;
  }
  openPanel(layout);
}

/** Shows the panel to the right of the focused pane, moving it there from the sidebar. */
export function openInSplit(layout: PluginWorkspaceLayout): void {
  const paneId = layout.get().focusedPaneId;
  function place(placement: PluginTabPlacement) {
    const { tabId } = layout.open({ panelId: PANEL_ID }, { placement });
    if (!isInMainPane(layout, tabId)) layout.move(tabId, placement);
  }
  if (!paneId) {
    place({ type: "focused" });
    return;
  }
  try {
    place({ type: "split", paneId, side: "right", size: 0.5 });
  } catch {
    // The pane is too deep in the layout to split again.
    place({ type: "pane", paneId });
  }
}
