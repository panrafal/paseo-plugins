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
import type { PullRequest, PullRequestStore } from "./pull-requests";
import {
  canEmbed,
  type EmbeddedPage,
  type EmbeddedPageState,
  mountPage,
  resolvePartition,
} from "./web";

/** Where the page was, so a tab that was unmounted or restored returns there. */
const savedPageSchema = z.object({ pullRequestUrl: z.string(), url: z.string() }).nullable();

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

function EmbeddedPullRequest(props: {
  theme: PluginTheme;
  tab: PluginTab;
  partition: string;
  pullRequest: PullRequest;
}) {
  const { theme, tab, partition, pullRequest } = props;
  const [saved, setSaved] = useTabState(tab, savedPageSchema, null);
  const [startUrl] = useState(() =>
    saved?.pullRequestUrl === pullRequest.url && /^https?:\/\//i.test(saved.url)
      ? saved.url
      : pullRequest.url,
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
      title: "GitHub pull request",
      onChange: setState,
    });
    page.current = mounted;
    return () => {
      page.current = null;
      mounted.destroy();
    };
  }, [partition, startUrl]);

  const saveUrl = useRef(setSaved);
  saveUrl.current = setSaved;
  useEffect(() => {
    saveUrl.current({ pullRequestUrl: pullRequest.url, url: state.url });
  }, [pullRequest.url, state.url]);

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
          icon="GitPullRequest"
          title="Pull request overview"
          onPress={() => page.current?.load(pullRequest.url)}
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

function DesktopPullRequest(props: {
  theme: PluginTheme;
  tab: PluginTab;
  pullRequest: PullRequest;
}) {
  const { theme, tab, pullRequest } = props;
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
        url={pullRequest.url}
      />
    );
  }
  if (!profile.partition) return <Message theme={theme} text="Loading…" />;
  return (
    <EmbeddedPullRequest
      key={pullRequest.url}
      theme={theme}
      tab={tab}
      partition={profile.partition}
      pullRequest={pullRequest}
    />
  );
}

export function createPullRequestPanel(store: PullRequestStore) {
  return function PullRequestPanel({ theme, workspaceId, tab }: PluginWorkspacePanelProps) {
    const pullRequest = useSyncExternalStore(
      store.subscribe,
      useCallback(() => store.get(workspaceId), [workspaceId]),
    );
    const loaded = useSyncExternalStore(store.subscribe, store.isLoaded);
    const layout = useWorkspaceLayout(workspaceId);
    const { setTitle } = tab;
    const title = pullRequest?.number ? `PR #${pullRequest.number}` : null;
    useEffect(() => setTitle(title), [setTitle, title]);

    if (!pullRequest) {
      return (
        <Message
          theme={theme}
          text={loaded ? "This workspace has no GitHub pull request yet." : "Loading…"}
        />
      );
    }
    if (!canEmbed()) {
      return (
        <Message
          theme={theme}
          text="GitHub can only be embedded in the Paseo desktop app."
          action={{
            title: "Show Paseo's pull request panel",
            onPress: () => void layout.open({ panelId: "paseo/pull-request" }),
          }}
          url={pullRequest.url}
        />
      );
    }
    return <DesktopPullRequest theme={theme} tab={tab} pullRequest={pullRequest} />;
  };
}
