import type { PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { ProviderIcon } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import { allowancePace, elapsedShare, footerWindows, usedPercent, windowSpan } from "../shared/allowance";
import { useAllowances, useMinuteClock } from "./use-allowances";

export function UsageFooter({ host, theme: { colors }, openScreen }: PluginSidebarItemProps) {
  const allowances = useAllowances(host.id);
  const now = useMinuteClock();
  const meters = (allowances.data?.providers ?? []).flatMap((provider) => {
    if (provider.status !== "available") return [];
    return footerWindows(provider.windows).map((window, index) => {
      const percent = Math.max(0, Math.min(100, usedPercent(window)!));
      const span = windowSpan(window, now);
      const elapsed = elapsedShare(span, now);
      const pace = allowancePace(window, span, now);
      const exhausted = percent === 100 && pace.kind !== "resetting";
      const danger = exhausted || (pace.kind === "runsOut" && percent >= 90);
      const status = exhausted ? "exhausted" : pace.kind === "runsOut" ? "runs out before reset" : "";
      const description = [provider.displayName, window.label, `${Math.round(percent)}% used`,
        elapsed === null ? "" : `${Math.round(elapsed * 100)}% elapsed`, status].filter(Boolean).join(", ");
      const fill = danger ? colors.statusDanger : pace.kind === "runsOut" ? colors.statusWarning : colors.foregroundMuted;
      const label = (window.shortLabel ?? window.label).replace(/^wk\b|\bwk$/gi, "").trim();
      return { provider, window, label, first: index === 0, percent, elapsed, description, fill };
    });
  });
  if (!meters.length) return null;
  return <Pressable accessibilityRole="button"
    accessibilityLabel={`Open Session usage. ${meters.map((meter) => meter.description).join(". ")}`}
    onPress={() => openScreen({ screenId: "session-usage" })}
    style={({ pressed }) => ({ minHeight: 28, paddingHorizontal: 8, paddingVertical: 4, flexDirection: "row",
      width: "100%", minWidth: 0, alignItems: "center", gap: 8, borderRadius: 6, backgroundColor: pressed ? colors.surface2 : "transparent" })}>
    {meters.map(({ provider, window, label, first, percent, elapsed, fill }) =>
      <View key={JSON.stringify([provider.providerId, window.id])} style={{ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 4 }}>
        {first && <ProviderIcon provider={provider.providerId} size={14} color={colors.foregroundMuted} />}
        <View style={{ flexGrow: 1, flexBasis: 8, height: 10, justifyContent: "center" }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: "hidden" }}>
            <View style={{ width: `${percent}%`, height: 6, borderRadius: 3, backgroundColor: fill }} />
          </View>
          {elapsed !== null && <View style={{ position: "absolute", left: `${elapsed * 100}%`, marginLeft: -1,
            width: 2, height: 10, borderRadius: 1, backgroundColor: colors.foreground }} />}
        </View>
        <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 12, fontVariant: ["tabular-nums"], flexShrink: 1 }}>
          {Math.round(percent)}%{label ? <Text style={{ color: colors.foregroundMuted }}>{` ${label}`}</Text> : null}
        </Text>
      </View>)}
  </Pressable>;
}
