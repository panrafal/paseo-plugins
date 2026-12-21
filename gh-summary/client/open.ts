import type { PluginWorkspaceLayout } from "@getpaseo/plugin/client";

export const PANEL_ID = "pull-request";

/** Reveals the panel, or opens it to the right of the focused pane when it is not open yet. */
export function openBesideFocusedPane(layout: PluginWorkspaceLayout): void {
  const paneId = layout.get().focusedPaneId;
  const target = { panelId: PANEL_ID };
  if (!paneId) {
    layout.open(target);
    return;
  }
  try {
    layout.open(target, { placement: { type: "split", paneId, side: "right", size: 0.5 } });
  } catch {
    // The pane is too deep in the layout to split again.
    layout.open(target, { placement: { type: "pane", paneId } });
  }
}

/** Shows the panel in the Explorer sidebar, moving it there if it is open elsewhere. */
export function openInSidebar(layout: PluginWorkspaceLayout): void {
  const { tabId } = layout.open({ panelId: PANEL_ID }, { placement: { type: "explorer" } });
  const { tabs, panes } = layout.get();
  const paneId = tabs.find((tab) => tab.id === tabId)?.paneId;
  if (panes.some((pane) => pane.id === paneId && pane.kind === "main")) {
    layout.move(tabId, { type: "explorer" });
  }
  layout.explorer.show();
}
