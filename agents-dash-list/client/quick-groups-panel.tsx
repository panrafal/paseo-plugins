import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/react-native";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  QUICK_GROUP_SECTION_LABELS,
  type QuickGroup,
  type QuickGroupSection,
} from "../shared/quick-groups";

/**
 * The quick-groups panel: "All" and every group the filtered feed falls into, by section. Picking
 * one narrows the list below without touching the stored filters; picking "All" undoes it.
 *
 * `side` draws a column at the left edge of a wide screen that folds to a narrow strip; `strip`
 * draws one horizontally scrolling row of chips above the list for narrow screens, folding to its
 * heading.
 */

export type QuickGroupsLayout = "side" | "strip";

export interface QuickGroupsPanelProps {
  sections: readonly QuickGroupSection[];
  /** Workspaces the feed holds before a quick group narrows it. */
  total: number;
  active: QuickGroup | null;
  onSelect(group: QuickGroup | null): void;
  /** Ids of pinned groups; they are also listed in the leading "Pinned" section. */
  pinned: ReadonlySet<string>;
  onTogglePin(id: string): void;
  collapsed: boolean;
  onToggleCollapsed(): void;
  layout: QuickGroupsLayout;
  /** Column width in `side` layout. */
  sideWidth: number;
  theme: PluginTheme;
}

export function QuickGroupsPanel(props: QuickGroupsPanelProps) {
  const { layout, theme } = props;
  const styles = useMemo(() => createStyles(theme), [theme]);
  return layout === "side" ? (
    <SidePanel {...props} styles={styles} />
  ) : (
    <StripPanel {...props} styles={styles} />
  );
}

type PanelStyles = ReturnType<typeof createStyles>;

function SidePanel({
  sections,
  total,
  active,
  onSelect,
  pinned,
  onTogglePin,
  collapsed,
  onToggleCollapsed,
  sideWidth,
  theme,
  styles,
}: QuickGroupsPanelProps & { styles: PanelStyles }) {
  if (collapsed) {
    return (
      <View style={styles.sideCollapsed}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show quick groups"
          accessibilityState={{ expanded: false }}
          hitSlop={6}
          onPress={onToggleCollapsed}
          style={styles.iconButton}
        >
          <Icon name="PanelLeftOpen" size={15} color={theme.colors.foregroundMuted} />
        </Pressable>
        {active ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear the quick group ${active.label}`}
            hitSlop={6}
            onPress={() => onSelect(null)}
            style={styles.iconButton}
          >
            <Icon name="FilterX" size={15} color={theme.colors.accent} />
          </Pressable>
        ) : null}
      </View>
    );
  }
  return (
    <View style={[styles.side, { width: sideWidth }]}>
      <View style={styles.sideHeader}>
        <Text style={styles.heading} numberOfLines={1}>
          Quick groups
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hide quick groups"
          accessibilityState={{ expanded: true }}
          hitSlop={6}
          onPress={onToggleCollapsed}
          style={styles.iconButton}
        >
          <Icon name="PanelLeftClose" size={15} color={theme.colors.foregroundMuted} />
        </Pressable>
      </View>
      <ScrollView style={styles.sideScroll} contentContainerStyle={styles.sideContent}>
        <GroupRow
          label="All"
          icon="LayoutList"
          count={total}
          selected={active === null}
          onPress={() => onSelect(null)}
          theme={theme}
          styles={styles}
        />
        {sections.map((section) => (
          <View key={section.kind} style={styles.section}>
            <Text style={styles.sectionLabel} numberOfLines={1}>
              {QUICK_GROUP_SECTION_LABELS[section.kind]}
            </Text>
            {section.groups.map((group) => (
              <GroupRow
                key={group.id}
                label={group.label}
                icon={group.icon}
                count={group.keys.size}
                selected={active?.id === group.id}
                onPress={() => onSelect(active?.id === group.id ? null : group)}
                pinned={pinned.has(group.id)}
                onTogglePin={() => onTogglePin(group.id)}
                theme={theme}
                styles={styles}
              />
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/**
 * One panel row. Pressing it picks the group; the pin toggle after the count shows while the row
 * is hovered, and a long press pins on touch screens.
 * "All" passes no pin handler and has no toggle.
 */
function GroupRow({
  label,
  icon,
  count,
  selected,
  onPress,
  pinned,
  onTogglePin,
  theme,
  styles,
}: {
  label: string;
  icon: string;
  count: number;
  selected: boolean;
  onPress(): void;
  pinned?: boolean;
  onTogglePin?(): void;
  theme: PluginTheme;
  styles: PanelStyles;
}) {
  // Hover is tracked on the whole row so moving onto the pin keeps it shown; while hidden the pin
  // is disabled, so a tap near the count on a touch screen never pins by accident.
  const [hovered, setHovered] = useState(false);
  const [pinHovered, setPinHovered] = useState(false);
  return (
    <View
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => {
        setHovered(false);
        setPinHovered(false);
      }}
      style={[styles.row, hovered ? styles.rowHovered : null, selected ? styles.rowSelected : null]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${count} ${count === 1 ? "workspace" : "workspaces"}`}
        accessibilityState={{ selected }}
        onPress={onPress}
        onLongPress={onTogglePin}
        style={styles.rowMain}
      >
        <Icon
          name={icon}
          size={13}
          color={selected ? theme.colors.accent : theme.colors.foregroundMuted}
        />
        <Text
          style={[styles.rowLabel, selected ? styles.rowLabelSelected : null]}
          numberOfLines={1}
        >
          {label}
        </Text>
        <Text style={styles.rowCount}>{count}</Text>
      </Pressable>
      {onTogglePin ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={pinned ? `Unpin ${label}` : `Pin ${label}`}
          onHoverIn={() => setPinHovered(true)}
          onHoverOut={() => setPinHovered(false)}
          disabled={!hovered}
          onPress={onTogglePin}
          style={[styles.pinButton, hovered ? null : styles.pinHidden]}
        >
          <Icon
            name={pinned ? "PinOff" : "Pin"}
            size={12}
            color={pinHovered ? theme.colors.foreground : theme.colors.foregroundMuted}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

function StripPanel({
  sections,
  total,
  active,
  onSelect,
  pinned,
  onTogglePin,
  collapsed,
  onToggleCollapsed,
  theme,
  styles,
}: QuickGroupsPanelProps & { styles: PanelStyles }) {
  return (
    <View style={styles.strip}>
      <View style={styles.stripHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={collapsed ? "Show quick groups" : "Hide quick groups"}
          accessibilityState={{ expanded: !collapsed }}
          onPress={onToggleCollapsed}
          style={styles.stripToggle}
        >
          <Icon
            name={collapsed ? "ChevronRight" : "ChevronDown"}
            size={13}
            color={theme.colors.foregroundMuted}
          />
          <Text style={styles.heading} numberOfLines={1}>
            Quick groups
          </Text>
          {collapsed && active ? (
            <Text style={styles.stripActive} numberOfLines={1}>
              · {active.label}
            </Text>
          ) : null}
        </Pressable>
        {collapsed && active ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear the quick group ${active.label}`}
            hitSlop={8}
            onPress={() => onSelect(null)}
            style={styles.iconButton}
          >
            <Icon name="X" size={13} color={theme.colors.foregroundMuted} />
          </Pressable>
        ) : null}
      </View>
      {collapsed ? null : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.stripContent}
        >
          <Chip
            label="All"
            count={total}
            icon="LayoutList"
            selected={active === null}
            onPress={() => onSelect(null)}
            theme={theme}
            styles={styles}
          />
          {sections.map((section) => (
            <View key={section.kind} style={styles.stripSection}>
              <Text style={styles.stripSectionLabel}>
                {QUICK_GROUP_SECTION_LABELS[section.kind]}
              </Text>
              {section.groups.map((group) => (
                <Chip
                  key={group.id}
                  label={group.label}
                  count={group.keys.size}
                  icon={group.icon}
                  selected={active?.id === group.id}
                  onPress={() => onSelect(active?.id === group.id ? null : group)}
                  pinned={pinned.has(group.id)}
                  onTogglePin={() => onTogglePin(group.id)}
                  theme={theme}
                  styles={styles}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function Chip({
  label,
  count,
  icon,
  selected,
  onPress,
  pinned,
  onTogglePin,
  theme,
  styles,
}: {
  label: string;
  count: number;
  icon: string;
  selected: boolean;
  onPress(): void;
  pinned?: boolean;
  /** Touch screens have no hover, so a chip pins and unpins on a long press. */
  onTogglePin?(): void;
  theme: PluginTheme;
  styles: PanelStyles;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${count} ${count === 1 ? "workspace" : "workspaces"}`}
      accessibilityHint={
        onTogglePin ? (pinned ? "Long press to unpin" : "Long press to pin") : undefined
      }
      accessibilityState={{ selected }}
      onPress={onPress}
      onLongPress={onTogglePin}
      style={({ pressed }) => [
        styles.chip,
        selected ? styles.chipSelected : null,
        pressed ? styles.chipPressed : null,
      ]}
    >
      <Icon
        name={icon}
        size={12}
        color={selected ? theme.colors.accent : theme.colors.foregroundMuted}
      />
      <Text style={[styles.chipLabel, selected ? styles.rowLabelSelected : null]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.rowCount}>{count}</Text>
    </Pressable>
  );
}

function createStyles(theme: PluginTheme) {
  return StyleSheet.create({
    side: {
      borderRightWidth: StyleSheet.hairlineWidth,
      borderRightColor: theme.colors.border,
      backgroundColor: theme.colors.surface0,
    },
    sideCollapsed: {
      width: 40,
      alignItems: "center",
      gap: 6,
      paddingTop: 10,
      borderRightWidth: StyleSheet.hairlineWidth,
      borderRightColor: theme.colors.border,
      backgroundColor: theme.colors.surface0,
    },
    sideHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingLeft: 14,
      paddingRight: 8,
      paddingTop: 12,
      paddingBottom: 6,
    },
    heading: {
      flex: 1,
      color: theme.colors.foregroundMuted,
      fontSize: 12,
      fontWeight: "700",
      letterSpacing: 0.3,
      textTransform: "uppercase",
    },
    iconButton: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
    sideScroll: { flex: 1 },
    sideContent: { paddingHorizontal: 8, paddingBottom: 16, gap: 2 },
    section: { gap: 2, marginTop: 10 },
    sectionLabel: {
      color: theme.colors.foregroundMuted,
      fontSize: 11,
      fontWeight: "600",
      paddingHorizontal: 8,
      paddingBottom: 2,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: 30,
      paddingLeft: 8,
      paddingRight: 2,
      borderRadius: 7,
    },
    rowMain: {
      flex: 1,
      minWidth: 0,
      alignSelf: "stretch",
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    pinButton: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
    pinHidden: { opacity: 0 },
    rowHovered: { backgroundColor: theme.colors.surface1 },
    rowSelected: { backgroundColor: theme.colors.surface2 },
    rowLabel: { flex: 1, minWidth: 0, color: theme.colors.foreground, fontSize: 13 },
    rowLabelSelected: { fontWeight: "700" },
    rowCount: {
      color: theme.colors.foregroundMuted,
      fontSize: 12,
      fontVariant: ["tabular-nums"],
    },

    strip: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
      paddingBottom: 6,
    },
    stripHeader: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      minHeight: 32,
    },
    stripToggle: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 },
    stripActive: {
      flexShrink: 1,
      color: theme.colors.foreground,
      fontSize: 12,
      fontWeight: "600",
    },
    stripContent: { paddingHorizontal: 16, gap: 6, alignItems: "center" },
    stripSection: { flexDirection: "row", alignItems: "center", gap: 6, marginLeft: 6 },
    stripSectionLabel: { color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "600" },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      height: 30,
      maxWidth: 220,
      paddingHorizontal: 10,
      borderRadius: 15,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface1,
    },
    chipSelected: { borderColor: theme.colors.accent, backgroundColor: theme.colors.surface2 },
    chipPressed: { opacity: 0.8 },
    chipLabel: { flexShrink: 1, color: theme.colors.foreground, fontSize: 13 },
  });
}
