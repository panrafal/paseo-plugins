import type {
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { ComposerPill } from "@getpaseo/plugin/client/ui";
import { type ComponentType, useEffect, useMemo } from "react";
import { createRelatedStore } from "./related-store";
import { RelatedPopover } from "./related-popover";
import { useRelatedWorkspaces } from "./use-related";

/**
 * Shows `Related · N` above the composer when other workspaces share a quick group with this
 * one, and nothing otherwise. The popover is bound to this pill's store, so it follows the list
 * live without depending on the popover IDs only newer apps pass.
 */
export function RelatedPill({ host, workspaceId, openPopover }: PluginComposerPillItemProps) {
  const related = useRelatedWorkspaces(host, workspaceId);
  const store = useMemo(createRelatedStore, []);
  const Content = useMemo<ComponentType<PluginComposerPillPopoverProps>>(
    () =>
      function BoundRelatedPopover(props: PluginComposerPillPopoverProps) {
        return <RelatedPopover {...props} store={store} />;
      },
    [store],
  );

  useEffect(() => {
    store.set(related);
  }, [store, related]);

  const count = related.items.length;
  if (count === 0) return null;
  return (
    <ComposerPill
      icon="Link"
      label={`Related · ${count}`}
      title={count === 1 ? "1 related workspace" : `${count} related workspaces`}
      onPress={() => {
        store.set(related);
        openPopover(Content);
      }}
    />
  );
}
