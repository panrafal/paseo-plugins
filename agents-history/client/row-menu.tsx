import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, Modal } from "@getpaseo/plugin/client/react-native";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  type GestureResponderEvent,
  Modal as NativeModal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

/**
 * A row's "more" button, like the one on the sidebar's agent rows: three stacked dots that open
 * the row's actions. On a desktop-sized layout the actions are a menu anchored under the button;
 * on a phone they are the host's sheet. Hover-only buttons cannot be reached on touch screens,
 * so `visible` is ignored when `compact`.
 */
const MENU_WIDTH = 200;
const MENU_GAP = 4;
const WINDOW_MARGIN = 8;

export interface RowMenuItem {
  id: string;
  label: string;
  icon: string;
  onSelect(): void;
}

interface Anchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function RowMenu({
  title,
  items,
  visible,
  compact,
  theme,
}: {
  /** Names the row in the button's accessible label and the sheet title. */
  title: string;
  items: readonly RowMenuItem[];
  /** Shown while the row is hovered; the button stays focusable while hidden. */
  visible: boolean;
  compact: boolean;
  theme: PluginTheme;
}) {
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const triggerRef = useRef<View>(null);
  const window = useWindowDimensions();

  const openMenu = useCallback(
    (event?: GestureResponderEvent) => {
      // Web bubbles presses to the card underneath; native ignores the call.
      event?.stopPropagation?.();
      const trigger = triggerRef.current;
      if (compact || !trigger) {
        setOpen(true);
        return;
      }
      trigger.measureInWindow((x, y, width, height) => {
        setAnchor({ x, y, width, height });
        setOpen(true);
      });
    },
    [compact],
  );
  const close = useCallback(() => setOpen(false), []);

  const rows = items.map((item) => (
    <MenuRow
      key={item.id}
      item={item}
      onPress={() => {
        close();
        item.onSelect();
      }}
      theme={theme}
      styles={styles}
    />
  ));

  return (
    <>
      <Pressable
        ref={triggerRef}
        accessibilityRole="button"
        accessibilityLabel={`More actions for ${title}`}
        accessibilityState={{ expanded: open }}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onPress={openMenu}
        style={({ pressed }) => [
          styles.trigger,
          compact || visible || hovered || open ? null : styles.triggerHidden,
          hovered || open ? styles.triggerHovered : null,
          pressed ? styles.triggerPressed : null,
        ]}
      >
        <Icon name="EllipsisVertical" size={14} color={theme.colors.foregroundMuted} />
      </Pressable>

      {compact ? (
        <Modal title={title} open={open} onOpenChange={setOpen}>
          <Modal.Content>
            <View style={styles.sheet}>{rows}</View>
          </Modal.Content>
        </Modal>
      ) : (
        <NativeModal transparent visible={open} animationType="none" onRequestClose={close}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close menu"
            onPress={close}
            style={styles.backdrop}
          />
          {anchor ? (
            <View accessibilityRole="menu" style={[styles.menu, menuPlacement(anchor, window.width)]}>
              {rows}
            </View>
          ) : null}
        </NativeModal>
      )}
    </>
  );
}

function MenuRow({
  item,
  onPress,
  theme,
  styles,
}: {
  item: RowMenuItem;
  onPress(): void;
  theme: PluginTheme;
  styles: MenuStyles;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={item.label}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        hovered ? styles.rowHovered : null,
        pressed ? styles.rowPressed : null,
      ]}
    >
      <Icon name={item.icon} size={14} color={theme.colors.foregroundMuted} />
      <Text style={styles.rowLabel} numberOfLines={1}>
        {item.label}
      </Text>
    </Pressable>
  );
}

/** Under the button, right edges aligned, nudged back inside the window. */
function menuPlacement(anchor: Anchor, windowWidth: number) {
  const width = Math.min(MENU_WIDTH, windowWidth - WINDOW_MARGIN * 2);
  const left = Math.max(
    WINDOW_MARGIN,
    Math.min(anchor.x + anchor.width - width, windowWidth - width - WINDOW_MARGIN),
  );
  return { left, top: anchor.y + anchor.height + MENU_GAP, width };
}

type MenuStyles = ReturnType<typeof createStyles>;

function createStyles(theme: PluginTheme) {
  return StyleSheet.create({
    trigger: {
      width: 26,
      height: 26,
      borderRadius: 6,
      alignItems: "center",
      justifyContent: "center",
    },
    triggerHidden: { opacity: 0 },
    triggerHovered: { backgroundColor: theme.colors.surface2 },
    triggerPressed: { opacity: 0.8 },

    backdrop: { ...StyleSheet.absoluteFillObject },
    menu: {
      position: "absolute",
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface1,
      padding: 4,
      shadowColor: "#000",
      shadowOpacity: 0.18,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 6,
    },
    sheet: { gap: 2 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      minHeight: 36,
      paddingVertical: 8,
      paddingHorizontal: 8,
      borderRadius: 8,
    },
    rowHovered: { backgroundColor: theme.colors.surface2 },
    rowPressed: { opacity: 0.8 },
    rowLabel: { color: theme.colors.foreground, fontSize: 13, flexShrink: 1 },
  });
}
