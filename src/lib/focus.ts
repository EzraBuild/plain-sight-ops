/**
 * Radix dialogs return focus to their trigger button when they close. A
 * dialog opened from the keyboard has no trigger, or the trigger isn't where
 * the user was, so these helpers remember the focused element and go back to it.
 */

/** The element that has focus now, unless that's just the page itself. */
export function focusedElement(): HTMLElement | null {
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/** Moves focus back to `element` if it's still on the page. Returns whether it did. */
export function restoreFocus(element: HTMLElement | null): boolean {
  if (!element?.isConnected) return false;
  element.focus();
  return document.activeElement === element;
}
