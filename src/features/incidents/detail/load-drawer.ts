/**
 * The detail panel is code-split from the list. The list preloads it while
 * idle, so opening the first incident doesn't wait on a download.
 */
export const loadIncidentDrawer = () => import('./incident-drawer');
