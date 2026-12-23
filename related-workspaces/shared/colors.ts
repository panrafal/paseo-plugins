import type { PluginTheme } from "@getpaseo/plugin";
import type { DashGroup } from "./model";

/**
 * Status colors, matching agents-dash-list's `shared/colors.ts`. `PluginTheme` has no scheme
 * flag, so darkness is read off the surface color it does supply.
 */

export type ColorScheme = "light" | "dark";

function relativeLuminance(hex: string): number | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex.trim());
  if (!match) return null;
  let digits = match[1] ?? "";
  if (digits.length === 3) digits = [...digits].map((character) => character + character).join("");
  const channel = (offset: number) => {
    const scaled = Number.parseInt(digits.slice(offset, offset + 2), 16) / 255;
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

export function themeScheme(theme: PluginTheme): ColorScheme {
  const luminance = relativeLuminance(theme.colors.surface0);
  if (luminance === null) return "dark";
  return luminance < 0.4 ? "dark" : "light";
}

const STATUS_RUNNING = { light: "#268ae0", dark: "#5caaf6" } as const;
const STATUS_MERGED = { light: "#7347af", dark: "#a890d5" } as const;

export function mergedColor(scheme: ColorScheme): string {
  return STATUS_MERGED[scheme];
}

export function groupColor(group: DashGroup, theme: PluginTheme, scheme: ColorScheme): string {
  switch (group) {
    case "waiting":
      return theme.colors.statusWarning;
    case "unread":
    case "accepted":
      return theme.colors.statusSuccess;
    case "working":
      return STATUS_RUNNING[scheme];
    case "failing":
      return theme.colors.statusDanger;
    case "idle":
      return theme.colors.foregroundMuted;
    case "closed":
      return STATUS_MERGED[scheme];
  }
}
