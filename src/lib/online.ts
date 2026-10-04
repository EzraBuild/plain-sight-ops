import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

/**
 * Whether the app thinks it has a connection, as TanStack Query sees it: the
 * browser's online and offline events. While offline, queries and mutations
 * pause instead of failing, and resume on their own when the connection is back.
 */
export function useOnline(): boolean {
  return useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline(),
    () => true,
  );
}

/**
 * TanStack Query assumes it's online until the browser says otherwise, so a
 * page opened without a connection would try (and fail) every request. Start
 * from what the browser knows instead.
 */
export function syncOnlineStatusAtStartup(): void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) onlineManager.setOnline(false);
}
