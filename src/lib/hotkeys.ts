/**
 * Single-key shortcuts, as in Gmail or Linear. They never fire while typing,
 * with Ctrl, Cmd or Alt held, or when the user has turned them off: speech
 * input and some assistive tools send letters as keystrokes, so WCAG 2.1.4
 * requires a way to switch single-character shortcuts off.
 */
import { useEffect, useEffectEvent, useSyncExternalStore, type RefObject } from 'react';

const PREFERENCE_KEY = 'plainsightops.single-key-shortcuts';

/** "Cmd" on Apple devices, "Ctrl" elsewhere, for showing modifier shortcuts. */
export function modifierKeyLabel(): string {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent) ? 'Cmd' : 'Ctrl';
}

const listeners = new Set<() => void>();

function readPreference(): boolean {
  try {
    return localStorage.getItem(PREFERENCE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export function useSingleKeyShortcuts(): boolean {
  return useSyncExternalStore(subscribe, readPreference, () => true);
}

export function setSingleKeyShortcuts(enabled: boolean): void {
  try {
    localStorage.setItem(PREFERENCE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Storage unavailable: the choice lasts until reload.
  }
  for (const listener of listeners) listener();
}

/** Inputs where letters are just letters. Checkboxes and buttons don't take text, so shortcuts still work there. */
const NON_TEXT_INPUTS = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file']);

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLInputElement && !NON_TEXT_INPUTS.has(target.type);
}

/** Layers that use letters themselves (menu typeahead, for instance) or sit above the page. */
const OVERLAY = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

/**
 * Where a set of shortcuts applies:
 * - 'page': focus is on the page, not in a dialog or menu (the default)
 * - 'anywhere': wherever focus is, except while typing
 * - a ref: focus is in the same dialog as that element
 */
export type HotkeyScope = 'page' | 'anywhere' | RefObject<HTMLElement | null>;

function inScope(scope: HotkeyScope, target: Element | null): boolean {
  if (scope === 'anywhere') return true;
  if (scope === 'page') return !target?.closest(OVERLAY);
  const layer = scope.current?.closest(OVERLAY);
  return Boolean(layer && target && layer.contains(target));
}

/** Keys are matched on `event.key`, so "?" means Shift+/ on most layouts. */
export function useHotkeys(
  bindings: Partial<Record<string, () => void>>,
  { enabled = true, scope = 'page' }: { enabled?: boolean; scope?: HotkeyScope } = {},
): void {
  const singleKeyShortcuts = useSingleKeyShortcuts();

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;
    const handler = bindings[event.key];
    if (!handler) return;
    if (!inScope(scope, event.target instanceof Element ? event.target : null)) return;
    event.preventDefault();
    handler();
  });

  const active = enabled && singleKeyShortcuts;
  useEffect(() => {
    if (!active) return;
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active]);
}
