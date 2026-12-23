import { openExternalUrl } from "@getpaseo/plugin/client";
import { Platform } from "react-native";

/**
 * The only module that touches the DOM and Paseo's desktop bridge.
 *
 * GitHub refuses to load in an iframe, so the page needs an Electron `<webview>`. Paseo's desktop
 * app attaches one only when its partition is a Paseo browser profile, and on startup it deletes
 * the storage of every profile missing from its catalog. The profile is therefore created through
 * the catalog (it shows up in Settings) instead of picking an arbitrary partition name.
 *
 * The webview is deliberately never registered as a Paseo browser tab: agents' browser tools only
 * see registered tabs, and their own tabs open in the default profile.
 */

const PROFILE_NAME = "GitHub PR";
const PROFILE_SLUG = "github-pr";

interface BrowserProfile {
  slug: string;
  name: string;
}

interface BrowserProfileBridge {
  listProfiles(): Promise<BrowserProfile[]>;
  createProfile(input: {
    name: string;
  }): Promise<{ ok: true; profile: BrowserProfile } | { ok: false; code: string }>;
}

interface WebElement {
  style: Record<string, string>;
  setAttribute(name: string, value: string): void;
  appendChild(child: WebElement): void;
  remove(): void;
  addEventListener(type: string, listener: (event: never) => void): void;
}

interface WebviewElement extends WebElement {
  canGoBack(): boolean;
  canGoForward(): boolean;
  goBack(): void;
  goForward(): void;
  reload(): void;
  loadURL(url: string): Promise<void>;
  executeJavaScript(code: string): Promise<unknown>;
}

// This plugin typechecks without the DOM library. Declare only what this module uses.
declare const document: {
  createElement(tag: "webview"): WebviewElement;
  addEventListener(type: string, listener: () => void, capture: boolean): void;
  removeEventListener(type: string, listener: () => void, capture: boolean): void;
};
declare const navigator: { userAgent: string };
declare const crypto: { randomUUID(): string };

function profileBridge(): BrowserProfileBridge | null {
  if (Platform.OS !== "web") return null;
  const browser = (
    globalThis as { paseoDesktop?: { browser?: Partial<BrowserProfileBridge> } }
  ).paseoDesktop?.browser;
  return typeof browser?.listProfiles === "function" && typeof browser.createProfile === "function"
    ? (browser as BrowserProfileBridge)
    : null;
}

/** True in a Paseo desktop app with named browser profiles. */
export function canEmbed(): boolean {
  return profileBridge() !== null;
}

/** Finds or creates the plugin's browser profile. Never falls back to the default profile. */
export async function resolvePartition(): Promise<string> {
  const bridge = profileBridge();
  if (!bridge) throw new Error("Browser profiles need the Paseo desktop app.");
  // The slug survives a rename in Settings; the name covers a slug that got a suffix.
  const find = async () => {
    const profiles = await bridge.listProfiles();
    return (
      profiles.find((profile) => profile.slug === PROFILE_SLUG) ??
      profiles.find((profile) => profile.name.toLowerCase() === PROFILE_NAME.toLowerCase())
    );
  };
  let profile = await find();
  if (!profile) {
    const created = await bridge.createProfile({ name: PROFILE_NAME });
    // "duplicate" means another panel or window created it in the meantime.
    profile = created.ok ? created.profile : await find();
    if (!profile) throw new Error("Could not create the GitHub PR browser profile.");
  }
  return `persist:paseo-profile-${profile.slug}`;
}

/**
 * Paseo turns new-tab requests into tabs only for registered browsers, so in this webview they
 * would do nothing. Same-site links open in place; other new-tab links go to the system browser.
 */
function newTabLinksScript(token: string): string {
  return `(() => {
    const onClick = (event) => {
      if (!event.isTrusted || event.button > 1) return;
      const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement && node.href);
      if (!link || !/^https?:$/.test(link.protocol) || link.hasAttribute("download")) return;
      const forced = event.button === 1 || event.ctrlKey || event.metaKey || event.shiftKey;
      if (!forced && link.target !== "_blank") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!forced && link.origin === location.origin) location.assign(link.href);
      else console.debug(${JSON.stringify(token)} + link.href);
    };
    addEventListener("click", onClick, true);
    addEventListener("auxclick", onClick, true);
  })()`;
}

export interface EmbeddedPageState {
  url: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  error: string | null;
}

export interface EmbeddedPage {
  back(): void;
  forward(): void;
  reload(): void;
  load(url: string): void;
  destroy(): void;
}

/** Mounts a page into `container`, the host element behind a React Native `View` on web. */
export function mountPage(input: {
  container: unknown;
  partition: string;
  url: string;
  title: string;
  onChange(state: EmbeddedPageState): void;
}): EmbeddedPage {
  const webview = document.createElement("webview");
  const token = `gh-summary:${crypto.randomUUID()}:`;
  let ready = false;
  let destroyed = false;
  let state: EmbeddedPageState = {
    url: input.url,
    loading: true,
    canGoBack: false,
    canGoForward: false,
    error: null,
  };

  function update(patch: Partial<EmbeddedPageState>) {
    if (destroyed) return;
    state = {
      ...state,
      ...patch,
      // Electron throws from webview methods until the first dom-ready.
      canGoBack: ready && webview.canGoBack(),
      canGoForward: ready && webview.canGoForward(),
    };
    input.onChange(state);
  }

  webview.setAttribute("partition", input.partition);
  webview.setAttribute("allowpopups", "true");
  webview.setAttribute("title", input.title);
  // As in Paseo's own tabs: some sites reject the app tokens Electron adds.
  webview.setAttribute(
    "useragent",
    navigator.userAgent.replace(/\s+(?:Paseo|Electron)\/\S+/g, ""),
  );
  Object.assign(webview.style, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    border: "0",
  });

  webview.addEventListener("dom-ready", () => {
    ready = true;
    void webview.executeJavaScript(newTabLinksScript(token)).catch(() => undefined);
    update({});
  });
  webview.addEventListener("did-start-loading", () => update({ loading: true, error: null }));
  webview.addEventListener("did-stop-loading", () => update({ loading: false }));
  webview.addEventListener("did-navigate", (event: { url: string }) => update({ url: event.url }));
  webview.addEventListener(
    "did-navigate-in-page",
    (event: { url: string; isMainFrame: boolean }) => {
      if (event.isMainFrame) update({ url: event.url });
    },
  );
  webview.addEventListener(
    "did-fail-load",
    (event: { errorCode: number; errorDescription: string; isMainFrame: boolean }) => {
      // -3 is an aborted load, which is what a redirect or a second click looks like.
      if (event.isMainFrame && event.errorCode !== -3) {
        update({ loading: false, error: event.errorDescription || `Error ${event.errorCode}` });
      }
    },
  );
  webview.addEventListener("render-process-gone", () =>
    update({ loading: false, error: "The page crashed." }),
  );
  webview.addEventListener("console-message", (event: { message: string }) => {
    if (!event.message.startsWith(token)) return;
    const url = event.message.slice(token.length);
    if (/^https?:\/\//i.test(url)) void openExternalUrl(url).catch(() => undefined);
  });

  // A webview swallows the pointer, which would freeze pane resizes and tab drags crossing it.
  const suspend = () => void (webview.style.pointerEvents = "none");
  const resume = () => void (webview.style.pointerEvents = "auto");
  const releases = ["pointerup", "dragend", "drop"];
  document.addEventListener("pointerdown", suspend, true);
  for (const type of releases) document.addEventListener(type, resume, true);

  webview.setAttribute("src", input.url);
  (input.container as WebElement).appendChild(webview);

  return {
    back: () => ready && webview.goBack(),
    forward: () => ready && webview.goForward(),
    reload: () => ready && webview.reload(),
    load(url) {
      if (ready) void webview.loadURL(url).catch(() => undefined);
      else webview.setAttribute("src", url);
    },
    destroy() {
      destroyed = true;
      document.removeEventListener("pointerdown", suspend, true);
      for (const type of releases) document.removeEventListener(type, resume, true);
      webview.remove();
    },
  };
}
