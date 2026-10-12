"use client";

import { nativePlatform } from "./native-app";

import type { PluginListenerHandle } from "@capacitor/core";
import type { AppPlugin } from "@capacitor/app";

/**
 * A page of another site (Stripe Checkout, its customer portal) opened from the Android app. Capacitor hands any host
 * other than saha-fit.com to the phone's browser and the app's page stays as it was, its button busy for ever: the page
 * is opened in a Chrome tab instead (@capacitor/browser), and the caller is told when the member is back. On the
 * website (and in the iPhone app, which never gets there) the page itself goes to the address, as before.
 */

/** Past this, the app in front again without its deep link means the tab was closed by hand (the deep link comes first). */
const DEEP_LINK_GRACE_MS = 800;
/** After a return without it, the deep link is still heard this long: a payment finished later (a bank app's approval). */
const LATE_DEEP_LINK_MS = 10 * 60 * 1000;

/** Stops hearing the late deep link of the last visit: a new visit hears its own (never two pages told of one link). */
let dropLateDeepLink: (() => void) | null = null;
/** Visits of this page still waiting for the member to come back. */
let openVisits = 0;
/** The last deep link given to a visit: the other listeners of the app hear it too, whatever their order. */
let lastReturn: string | null = null;

/**
 * The deep link is a visit's from here: one still waits for it (its tab is open, or the member came back without it a
 * few minutes ago), or was just given it. Otherwise no page here will handle it (the app was closed and opened again).
 */
export const isReturnClaimed = (url: string) => openVisits > 0 || dropLateDeepLink !== null || url === lastReturn;

export interface ExternalPageOptions {
  /** The addresses that end the visit: the deep link the page at the end of the tab opens the app with. */
  isReturn: (url: string) => boolean;
  /**
   * Called back in the app: with that deep link, or null when the member came back another way. After a null it is
   * called once more if the deep link still comes within a few minutes (the payment went through in the meantime).
   */
  onReturn: (returnUrl: string | null) => void;
}

const removeListener = (handle: Promise<PluginListenerHandle>) => void handle.then((listener) => listener.remove()).catch(() => undefined);

/** Back in the app without the deep link: it is still heard for a while, then forgotten. */
function hearLateDeepLink(App: AppPlugin, { isReturn, onReturn }: ExternalPageOptions) {
  let over = false;
  const handle = App.addListener("appUrlOpen", ({ url }) => {
    if (over || !isReturn(url)) return;
    drop();
    lastReturn = url;
    onReturn(url);
  });
  const timer = setTimeout(() => drop(), LATE_DEEP_LINK_MS);
  const drop = () => {
    over = true;
    clearTimeout(timer);
    if (dropLateDeepLink === drop) dropLateDeepLink = null;
    removeListener(handle);
  };
  dropLateDeepLink = drop;
}

/**
 * Opens `url`. "tab": in a Chrome tab of the Android app, this page stays (its buttons can be used again); "page": this
 * page is leaving for `url`.
 */
export async function openExternalPage(url: string, options: ExternalPageOptions): Promise<"tab" | "page"> {
  const { isReturn, onReturn } = options;
  if (nativePlatform() !== "android") {
    window.location.assign(url);
    return "page";
  }
  dropLateDeepLink?.();
  openVisits += 1;
  const handles: Promise<PluginListenerHandle>[] = [];
  let app: AppPlugin | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let done = false;
  const finish = (returnUrl: string | null) => {
    if (done) return;
    done = true;
    openVisits -= 1;
    if (returnUrl !== null) lastReturn = returnUrl;
    clearTimeout(timer);
    for (const handle of handles) removeListener(handle);
    onReturn(returnUrl);
    if (returnUrl === null && app) hearLateDeepLink(app, options);
  };
  // The app in front again (tab closed, or the deep link): the deep link, when the page sent one, wins
  const backSoon = () => {
    if (done) return;
    clearTimeout(timer);
    timer = setTimeout(() => finish(null), DEEP_LINK_GRACE_MS);
  };
  // Chrome also says "finished" when another app only came in front of the tab (the bank's app for 3-D Secure): the
  // visit ends with SahaFit itself in front again (its "resume" follows when it is not yet)
  const tabFinished = () => {
    if (!app) return backSoon();
    void app
      .getState()
      .then(({ isActive }) => {
        if (isActive) backSoon();
      })
      .catch(() => undefined);
  };
  try {
    const { App } = await import("@capacitor/app");
    const fromDeepLink = ({ url: opened }: { url: string }) => {
      if (isReturn(opened)) finish(opened);
    };
    handles.push(App.addListener("appUrlOpen", fromDeepLink), App.addListener("resume", backSoon));
    app = App;
  } catch {
    // Without the app plugin, the page is not told: its buttons are usable again all the same
  }
  try {
    const { Browser } = await import("@capacitor/browser");
    handles.push(Browser.addListener("browserFinished", tabFinished));
    await Promise.allSettled(handles);
    await Browser.open({ url, toolbarColor: "#0f0f10" });
  } catch {
    // An app built without the browser plugin: Capacitor hands the address to the phone's browser, the page stays
    window.location.assign(url);
  }
  return "tab";
}
