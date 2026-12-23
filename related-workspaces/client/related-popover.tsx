import type { PluginTheme } from "@getpaseo/plugin";
import type { PluginComposerPillPopoverProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/react-native";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import { type ColorScheme, groupColor, mergedColor, themeScheme } from "../shared/colors";
import {
  DASH_GROUP_ICONS,
  DASH_GROUP_LABELS,
  type DashPullRequest,
  formatTimeAgo,
} from "../shared/model";
import type { RelatedWorkspace } from "../shared/related";
import { OPEN_SCREEN_ID, openTargetParams } from "./open-screen";
import { type RelatedStore, useRelatedSnapshot } from "./related-store";

type Styles = ReturnType<typeof createStyles>;

function createStyles(theme: PluginTheme, compact: boolean) {
  const { colors } = theme;
  return {
    root: { flex: 1, minHeight: 0, backgroundColor: colors.surface0 },
    header: {
      paddingHorizontal: 14,
      paddingTop: compact ? 4 : 12,
      paddingBottom: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    title: { color: colors.foreground, fontSize: 14, fontWeight: "600" as const },
    subtitle: { color: colors.foregroundMuted, fontSize: 12, marginTop: 2 },
    list: { flex: 1 },
    listContent: { paddingVertical: 4 },
    row: {
      flexDirection: "row" as const,
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: compact ? 10 : 8,
    },
    rowPressed: { backgroundColor: colors.surface1 },
    statusIcon: { paddingTop: 2 },
    body: { flex: 1, minWidth: 0, gap: 3 },
    nameLine: { flexDirection: "row" as const, alignItems: "center" as const, gap: 8 },
    name: { flex: 1, color: colors.foreground, fontSize: 14, fontWeight: "500" as const },
    time: { color: colors.foregroundMuted, fontSize: 12, fontVariant: ["tabular-nums" as const] },
    meta: { color: colors.foregroundMuted, fontSize: 12 },
    chips: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 4, marginTop: 2 },
    chip: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 3,
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipText: { color: colors.foregroundMuted, fontSize: 11 },
    badge: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 3,
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 4,
      backgroundColor: colors.surface2,
    },
    badgeText: { color: colors.foreground, fontSize: 11, fontWeight: "600" as const },
    empty: { padding: 14, color: colors.foregroundMuted, fontSize: 13 },
  };
}

function pullRequestColor(
  pullRequest: DashPullRequest,
  theme: PluginTheme,
  scheme: ColorScheme,
): string {
  if (pullRequest.state === "merged") return mergedColor(scheme);
  if (pullRequest.state === "closed") return theme.colors.statusDanger;
  if (pullRequest.checks === "failed" || pullRequest.review === "changes_requested") {
    return theme.colors.statusDanger;
  }
  if (pullRequest.isDraft) return theme.colors.foregroundMuted;
  return theme.colors.statusSuccess;
}

function pullRequestText(pullRequest: DashPullRequest): string {
  const number = pullRequest.number !== null ? `#${pullRequest.number}` : "PR";
  if (pullRequest.state !== "open") return `${number} ${pullRequest.state}`;
  if (pullRequest.isDraft) return `${number} draft`;
  if (pullRequest.review === "approved") return `${number} approved`;
  if (pullRequest.checks === "failed") return `${number} checks failed`;
  return number;
}

function Chip({
  icon,
  label,
  color,
  styles,
}: {
  icon: string;
  label: string;
  color?: string;
  styles: Styles;
}) {
  return (
    <View style={styles.chip}>
      <Icon name={icon} size={11} color={color ?? styles.chipText.color} />
      <Text style={[styles.chipText, color ? { color } : null]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function RelatedRow({
  item,
  multiHost,
  now,
  theme,
  scheme,
  styles,
  onOpen,
}: {
  item: RelatedWorkspace;
  multiHost: boolean;
  now: number;
  theme: PluginTheme;
  scheme: ColorScheme;
  styles: Styles;
  onOpen(item: RelatedWorkspace): void;
}) {
  const { workspace, relations } = item;
  const statusColor = groupColor(workspace.group, theme, scheme);
  const statusLabel = DASH_GROUP_LABELS[workspace.group];
  const meta = [
    workspace.projectName,
    workspace.branch && workspace.branch !== workspace.name ? workspace.branch : null,
    multiHost ? workspace.hostLabel : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const agentCount = workspace.agents.length;
  const pullRequest = workspace.pullRequest;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${workspace.name}, ${statusLabel}, ${workspace.projectName}`}
      onPress={() => onOpen(item)}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.row,
        pressed || hovered ? styles.rowPressed : null,
      ]}
    >
      <View style={styles.statusIcon} accessibilityLabel={statusLabel}>
        <Icon name={DASH_GROUP_ICONS[workspace.group]} size={14} color={statusColor} />
      </View>
      <View style={styles.body}>
        <View style={styles.nameLine}>
          <Text style={styles.name} numberOfLines={1}>
            {workspace.name}
          </Text>
          <Text style={styles.time}>{formatTimeAgo(workspace.lastActivityAt, now)}</Text>
        </View>
        <Text style={styles.meta} numberOfLines={1}>
          <Text style={{ color: statusColor }}>{statusLabel}</Text>
          {meta ? ` · ${meta}` : ""}
        </Text>
        <View style={styles.chips}>
          {relations.map((relation) => (
            <View
              key={relation.id}
              style={styles.badge}
              accessibilityLabel={`Related by ${relation.label}`}
            >
              <Icon name={relation.icon} size={11} color={styles.badgeText.color} />
              <Text style={styles.badgeText} numberOfLines={1}>
                {relation.label}
              </Text>
            </View>
          ))}
          {pullRequest ? (
            <Chip
              icon={pullRequest.state === "merged" ? "GitMerge" : "GitPullRequest"}
              label={pullRequestText(pullRequest)}
              color={pullRequestColor(pullRequest, theme, scheme)}
              styles={styles}
            />
          ) : null}
          {agentCount > 0 ? (
            <Chip
              icon="Bot"
              label={agentCount === 1 ? "1 agent" : `${agentCount} agents`}
              styles={styles}
            />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export function RelatedPopover({
  theme,
  layout,
  openScreen,
  store,
}: PluginComposerPillPopoverProps & { store: RelatedStore }) {
  const snapshot = useRelatedSnapshot(store);
  const styles = useMemo(() => createStyles(theme, layout.compact), [theme, layout.compact]);
  const scheme = themeScheme(theme);
  const now = Date.now();
  const count = snapshot.items.length;

  const onOpen = ({ workspace }: RelatedWorkspace) => {
    openScreen({
      screenId: OPEN_SCREEN_ID,
      params: openTargetParams({
        serverId: workspace.serverId,
        workspaceId: workspace.id,
        agentId: workspace.agents[0]?.id,
        name: workspace.name,
      }),
    });
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>Related workspaces</Text>
        <Text style={styles.subtitle}>
          Same task, pull request, name prefix, or spawned from one another
        </Text>
      </View>
      {count === 0 ? (
        <Text style={styles.empty}>
          {snapshot.loading ? "Loading workspaces…" : "No related workspaces."}
        </Text>
      ) : (
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {snapshot.items.map((item) => (
            <RelatedRow
              key={`${item.workspace.serverId}/${item.workspace.id}`}
              item={item}
              multiHost={snapshot.multiHost}
              now={now}
              theme={theme}
              scheme={scheme}
              styles={styles}
              onOpen={onOpen}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}
