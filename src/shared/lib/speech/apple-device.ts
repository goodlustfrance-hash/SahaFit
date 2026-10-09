/**
 * iPhone, iPad or iPod (Safari, another iOS browser, or the SahaFit app's WKWebView). iPadOS Safari presents itself as a
 * Mac: a "Macintosh" with a touch screen is an iPad. Used to show where iOS downloads its better voices.
 */
export function isAppleMobile(userAgent: string, maxTouchPoints = 0): boolean {
  return /\b(iPhone|iPad|iPod)\b/.test(userAgent) || (/\bMacintosh\b/.test(userAgent) && maxTouchPoints > 1);
}

/** isAppleMobile() for the current browser; false on the server. */
export function isAppleMobileBrowser(): boolean {
  try {
    return typeof navigator !== "undefined" && isAppleMobile(navigator.userAgent ?? "", navigator.maxTouchPoints ?? 0);
  } catch {
    return false;
  }
}
