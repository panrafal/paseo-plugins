import type { PluginTheme } from "@getpaseo/plugin";
import {
  type PluginTab,
  type PluginWorkspacePanelProps,
  useTabState,
  useWorkspaceLayout,
} from "@getpaseo/plugin/client";
import { ExternalLink, Icon } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Pressable, Text, View } from "react-native";
import { z } from "zod";
import { type GitHubPage, type GitHubPageStore, PAGE_ICONS } from "./pages";
import {
  canEmbed,
  type EmbeddedPage,
  type EmbeddedPageState,
  mountPage,
  resolvePartition,
} from "./web";

/** Where the page was, so a tab that was unmounted or restored returns there. */
const savedPageSchema = z.object({ homeUrl: z.string(), url: z.string() }).nullable();

/**
 * The last `revision` each tab acted on. Paseo raises it every time the button or a command opens
 * the panel, also while the tab is unmounted, and starts over with the app, as this map does.
 */
const handledRevisions = new Map<string, number>();

function ToolbarButton(props: {
  theme: PluginTheme;
  icon: string;
  title: string;
  disabled?: boolean;
  onPress(): void;
}) {
  const { theme, icon, title, disabled = false, onPress } = props;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        padding: 6,
        borderRadius: 6,
        opacity: disabled ? 0.4 : 1,
        backgroundColor: pressed ? theme.colors.surface2 : "transparent",
      })}
    >
      <Icon name={icon} size={16} color={theme.colors.foregroundMuted} />
    </Pressable>
  );
}

function Message(props: {
  theme: PluginTheme;
  text: string;
  action?: { title: string; onPress(): void };
  url?: string;
}) {
  const { theme, text, action, url } = props;
  const fontSize = theme.fontSize?.base ?? 14;
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        padding: 24,
        backgroundColor: theme.colors.surface0,
      }}
    >
      <Text style={{ color: theme.colors.foregroundMuted, fontSize, textAlign: "center" }}>
        {text}
      </Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={action.onPress}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 6,
            backgroundColor: theme.colors.surface2,
          }}
        >
          <Text style={{ color: theme.colors.foreground, fontSize }}>{action.title}</Text>
        </Pressable>
      ) : null}
      {url ? <ExternalLink href={url}>Open on GitHub</ExternalLink> : null}
    </View>
  );
}

function EmbeddedGitHub(props: {
  theme: PluginTheme;
  tab: PluginTab;
  partition: string;
  home: GitHubPage;
  tabKey: string;
  revision: number;
}) {
  const { theme, tab, partition, home, tabKey, revision } = props;
  const isRequested = revision > (handledRevisions.get(tabKey) ?? 0);
  const [saved, setSaved] = useTabState(tab, savedPageSchema, null);
  const [startUrl] = useState(() =>
    !isRequested && saved?.homeUrl === home.url && /^https?:\/\//i.test(saved.url)
      ? saved.url
      : home.url,
  );
  const container = useRef<View>(null);
  const page = useRef<EmbeddedPage | null>(null);
  const [state, setState] = useState<EmbeddedPageState>({
    url: startUrl,
    loading: true,
    canGoBack: false,
    canGoForward: false,
    error: null,
  });

  useEffect(() => {
    const mounted = mountPage({
      container: container.current,
      partition,
      url: startUrl,
      title: "GitHub",
      onChange: setState,
    });
    page.current = mounted;
    return () => {
      page.current = null;
      mounted.destroy();
    };
  }, [partition, startUrl]);

  // Opening the panel again asks for the overview. A page already there keeps its state.
  const currentUrl = useRef(startUrl);
  currentUrl.current = state.url;
  useEffect(() => {
    if (revision <= (handledRevisions.get(tabKey) ?? 0)) return;
    handledRevisions.set(tabKey, revision);
    if (currentUrl.current.replace(/\/$/, "") !== home.url.replace(/\/$/, "")) {
      page.current?.load(home.url);
    }
  }, [tabKey, revision, home.url]);

  const saveUrl = useRef(setSaved);
  saveUrl.current = setSaved;
  useEffect(() => {
    saveUrl.current({ homeUrl: home.url, url: state.url });
  }, [home.url, state.url]);

  const detail = state.error ?? (state.loading ? "Loading…" : state.url.replace(/^https?:\/\//, ""));
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 2,
          paddingHorizontal: 6,
          paddingVertical: 4,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
        }}
      >
        <ToolbarButton
          theme={theme}
          icon="ArrowLeft"
          title="Back"
          disabled={!state.canGoBack}
          onPress={() => page.current?.back()}
        />
        <ToolbarButton
          theme={theme}
          icon="ArrowRight"
          title="Forward"
          disabled={!state.canGoForward}
          onPress={() => page.current?.forward()}
        />
        <ToolbarButton
          theme={theme}
          icon="RotateCw"
          title="Reload"
          onPress={() => page.current?.reload()}
        />
        <ToolbarButton
          theme={theme}
          icon={PAGE_ICONS[home.kind]}
          title={home.kind === "pull-request" ? "Pull request overview" : "Repository overview"}
          onPress={() => page.current?.load(home.url)}
        />
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            paddingHorizontal: 6,
            fontSize: theme.fontSize?.sm ?? 12,
            color: state.error ? theme.colors.statusDanger : theme.colors.foregroundMuted,
          }}
        >
          {detail}
        </Text>
        <ExternalLink href={state.url} accessibilityLabel="Open in system browser">
          <Icon name="ExternalLink" size={16} color={theme.colors.foregroundMuted} />
        </ExternalLink>
      </View>
      <View ref={container} style={{ flex: 1, minHeight: 0, overflow: "hidden" }} />
    </View>
  );
}

function DesktopGitHub(props: {
  theme: PluginTheme;
  tab: PluginTab;
  home: GitHubPage;
  tabKey: string;
  revision: number;
}) {
  const { theme, tab, home, tabKey, revision } = props;
  const [attempt, setAttempt] = useState(0);
  const [profile, setProfile] = useState<{ partition?: string; error?: string }>({});

  useEffect(() => {
    let current = true;
    setProfile({});
    resolvePartition().then(
      (partition) => current && setProfile({ partition }),
      (error: unknown) =>
        current && setProfile({ error: error instanceof Error ? error.message : String(error) }),
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  if (profile.error) {
    return (
      <Message
        theme={theme}
        text={profile.error}
        action={{ title: "Try again", onPress: () => setAttempt((value) => value + 1) }}
        url={home.url}
      />
    );
  }
  if (!profile.partition) return <Message theme={theme} text="Loading…" />;
  // No key on the page: a workspace that gains, loses or changes its pull request keeps what is
  // open. The header button and the overview button load the new page when pressed.
  return (
    <EmbeddedGitHub
      theme={theme}
      tab={tab}
      partition={profile.partition}
      home={home}
      tabKey={tabKey}
      revision={revision}
    />
  );
}

export function createGitHubPanel(store: GitHubPageStore) {
  return function GitHubPanel({
    theme,
    workspaceId,
    tab,
    revision,
  }: PluginWorkspacePanelProps) {
    const home = useSyncExternalStore(
      store.subscribe,
      useCallback(() => store.get(workspaceId), [workspaceId]),
    );
    const loaded = useSyncExternalStore(store.subscribe, store.isLoaded);
    const layout = useWorkspaceLayout(workspaceId);
    const { setTitle } = tab;
    const title = home?.kind === "pull-request" ? `PR ${home.label.replace(/^PR$/, "")}`.trim() : null;
    useEffect(() => setTitle(title), [setTitle, title]);

    if (!home) {
      return (
        <Message
          theme={theme}
          text={loaded ? "This workspace has no GitHub repository." : "Loading…"}
        />
      );
    }
    if (!canEmbed()) {
      return (
        <Message
          theme={theme}
          text="GitHub can only be embedded in the Paseo desktop app."
          action={
            home.kind === "pull-request"
              ? {
                  title: "Show Paseo's pull request panel",
                  onPress: () => void layout.open({ panelId: "paseo/pull-request" }),
                }
              : undefined
          }
          url={home.url}
        />
      );
    }
    return (
      <DesktopGitHub
        theme={theme}
        tab={tab}
        home={home}
        tabKey={`${workspaceId}:${tab.id}`}
        revision={revision}
      />
    );
  };
}
