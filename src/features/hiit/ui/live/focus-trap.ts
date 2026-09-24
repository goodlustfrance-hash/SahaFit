/**
 * Tab containment of a modal view (the live focus view covers the page: the header, bottom navigation and footer behind it
 * must never take the keyboard focus). Pure helper, tested with vitest; the screen gives it the focusable elements of the
 * view in document order.
 */

/** Elements a Tab press can reach, before filtering out the hidden ones and negative tabindex. */
export const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]",
].join(",");

/**
 * Where a Tab (or Shift+Tab) press must send the focus, or null to let the browser move it:
 * - focus outside the view (the page behind, or nothing): to the first element (last with Shift);
 * - on the last element (first with Shift): wraps to the other end;
 * - anywhere else inside: the browser's own order stays inside the view.
 */
export function trapTabTarget<T>(focusables: readonly T[], active: T | null, activeInside: boolean, shift: boolean): T | null {
  if (focusables.length === 0) return null;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (!activeInside || active === null) return shift ? last : first;
  if (shift && active === first) return last;
  if (!shift && active === last) return first;
  return null;
}

/**
 * True when nothing holds the keyboard focus: the focused element was removed from the page (a closed dialog, a replaced
 * button) and the browser fell back to the body. The screens then give the focus back to the control that opened it.
 */
export function isFocusLost(doc: { activeElement: unknown; body: unknown }): boolean {
  return doc.activeElement === null || doc.activeElement === doc.body;
}
