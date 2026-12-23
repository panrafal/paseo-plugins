import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { useEffect, useMemo } from "react";
import { Pressable, Text, View } from "react-native";

/**
 * Popovers get no `navigation`, so a row press opens this screen, which has it, and the screen
 * moves on to the workspace right away. Each press carries a fresh `nonce`; a nonce already
 * handled means the user came back here (Back), so the screen waits for a press instead of
 * bouncing them forward again.
 */

export const OPEN_SCREEN_ID = "open";

export interface OpenTarget {
  serverId: string;
  workspaceId: string;
  /** The workspace's most important root agent, opened instead of the bare workspace. */
  agentId?: string;
  name: string;
}

let nonceCounter = 0;

export function openTargetParams(target: OpenTarget): Record<string, string> {
  nonceCounter += 1;
  return {
    serverId: target.serverId,
    workspaceId: target.workspaceId,
    ...(target.agentId ? { agentId: target.agentId } : {}),
    name: target.name,
    nonce: `${Date.now()}-${nonceCounter}`,
  };
}

const handledNonces = new Set<string>();

export function OpenWorkspaceScreen({ params, navigation, theme, layout }: PluginScreenProps) {
  const { serverId, workspaceId, agentId, name, nonce } = params;

  const open = useMemo(() => {
    if (!navigation || !workspaceId) return null;
    return () => {
      if (agentId) navigation.openAgent({ agentId, serverId });
      else navigation.openWorkspace({ workspaceId, serverId });
    };
  }, [navigation, serverId, workspaceId, agentId]);

  useEffect(() => {
    if (!open || !nonce || handledNonces.has(nonce)) return;
    handledNonces.add(nonce);
    open();
  }, [open, nonce]);

  const styles = useMemo(
    () => ({
      screen: {
        flex: 1,
        padding: layout.compact ? 16 : 24,
        gap: 12,
        backgroundColor: theme.colors.surface0,
      },
      text: { color: theme.colors.foregroundMuted, fontSize: 14 },
      button: {
        alignSelf: "flex-start" as const,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 6,
        backgroundColor: theme.colors.accent,
      },
      buttonText: { color: theme.colors.accentForeground, fontSize: 14, fontWeight: "600" as const },
    }),
    [theme, layout.compact],
  );

  if (!open) {
    return (
      <View style={styles.screen}>
        <Text style={styles.text}>
          This Paseo app cannot switch workspaces from a plugin. Open {name || "the workspace"} from
          the sidebar.
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.screen}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${name || "workspace"}`}
        onPress={open}
        style={styles.button}
      >
        <Text style={styles.buttonText}>Open {name || "workspace"}</Text>
      </Pressable>
    </View>
  );
}
