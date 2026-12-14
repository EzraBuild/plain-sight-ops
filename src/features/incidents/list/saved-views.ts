/**
 * Saved views: named filter and sort combinations, kept in this browser.
 *
 * A view is stored as the same search string the URL uses, and is read back
 * through the lenient URL parser. Storage is as untrusted as the address bar:
 * another tab, an older version of the app or a hand edit can leave anything
 * there, and invalid parts are dropped instead of breaking the list.
 */
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { DEFAULT_LIST_QUERY, parseListQuery, toListSearchParams, type IncidentListQuery } from '@/api/list-query';
import { createId } from '@/lib/id';

/** What a view restores. Pagination isn't part of it: a view always opens on page 1 at your page size. */
export type ViewQuery = Pick<
  IncidentListQuery,
  'q' | 'status' | 'severity' | 'service' | 'createdFrom' | 'createdTo' | 'sort' | 'order'
>;

export interface SavedView {
  id: string;
  name: string;
  query: ViewQuery;
}

const STORAGE_KEY = 'plainsightops.saved-views';
export const VIEW_NAME_MAX_LENGTH = 40;
export const MAX_SAVED_VIEWS = 20;

export function toViewQuery({
  q,
  status,
  severity,
  service,
  createdFrom,
  createdTo,
  sort,
  order,
}: IncidentListQuery | ViewQuery): ViewQuery {
  return { q, status, severity, service, createdFrom, createdTo, sort, order };
}

/** Canonical form, so two views with the same filters compare equal whatever order they were picked in. */
export function viewSearch(query: ViewQuery): string {
  return toListSearchParams({ ...DEFAULT_LIST_QUERY, ...query }, { omitDefaults: true }).toString();
}

export function isSameView(a: ViewQuery, b: ViewQuery): boolean {
  return viewSearch(a) === viewSearch(b);
}

const view = (id: string, name: string, query: Partial<ViewQuery>): SavedView => ({
  id,
  name,
  query: toViewQuery({ ...DEFAULT_LIST_QUERY, ...query }),
});

/** Built in, so the menu is useful before anything has been saved. */
export const SUGGESTED_VIEWS: readonly SavedView[] = [
  view('suggested-all', 'All incidents', {}),
  view('suggested-triggered', 'Needs acknowledgement', { status: ['triggered'] }),
  view('suggested-urgent', 'Open critical and high', {
    status: ['triggered', 'acknowledged', 'investigating'],
    severity: ['critical', 'high'],
    sort: 'severity',
  }),
  view('suggested-resolved', 'Recently resolved', { status: ['resolved'] }),
];

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

const storedViewsSchema = z
  .array(
    z.object({
      id: z.string().min(1).max(64),
      name: z.string().trim().min(1).max(VIEW_NAME_MAX_LENGTH),
      search: z.string().max(2000),
    }),
  )
  .max(MAX_SAVED_VIEWS);

function parseStoredViews(raw: string | null): SavedView[] {
  if (!raw) return [];
  try {
    const stored = storedViewsSchema.safeParse(JSON.parse(raw));
    if (!stored.success) return [];
    return stored.data.map(({ id, name, search }) => ({
      id,
      name,
      query: toViewQuery(parseListQuery(new URLSearchParams(search))),
    }));
  } catch {
    return [];
  }
}

function readRaw(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

// useSyncExternalStore needs the same array back until the data changes.
let snapshot: { raw: string | null; views: SavedView[] } | undefined;

function getSavedViews(): SavedView[] {
  const raw = readRaw();
  if (snapshot?.raw !== raw) snapshot = { raw, views: parseStoredViews(raw) };
  return snapshot.views;
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Keeps tabs in step: another tab saving a view updates this one's menu.
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function writeViews(views: SavedView[]): boolean {
  const stored = views.map(({ id, name, query }) => ({ id, name, search: viewSearch(query) }));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    return false;
  }
  for (const listener of listeners) listener();
  return true;
}

export function useSavedViews(): SavedView[] {
  return useSyncExternalStore(subscribe, getSavedViews, () => []);
}

// ---------------------------------------------------------------------------
// Changes
// ---------------------------------------------------------------------------

export type SaveViewResult = { ok: true; view: SavedView; replaced: boolean } | { ok: false; error: string };

/** Saves the query under `name`. Saving under a name that already exists updates that view. */
export function saveView(name: string, query: ViewQuery): SaveViewResult {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: 'Enter a name for the view.' };
  if (trimmed.length > VIEW_NAME_MAX_LENGTH) {
    return { ok: false, error: `Use ${VIEW_NAME_MAX_LENGTH} characters or fewer.` };
  }

  const views = getSavedViews();
  const existing = views.find((candidate) => candidate.name.toLowerCase() === trimmed.toLowerCase());
  if (!existing && views.length >= MAX_SAVED_VIEWS) {
    return { ok: false, error: `You can save up to ${MAX_SAVED_VIEWS} views. Delete one first.` };
  }

  const saved: SavedView = { id: existing?.id ?? createId(), name: trimmed, query: toViewQuery(query) };
  const next = existing ? views.map((candidate) => (candidate.id === existing.id ? saved : candidate)) : [...views, saved];
  if (!writeViews(next)) return { ok: false, error: "Couldn't save the view. This browser isn't allowing storage." };
  return { ok: true, view: saved, replaced: Boolean(existing) };
}

export function deleteView(id: string): void {
  writeViews(getSavedViews().filter((candidate) => candidate.id !== id));
}

/** Puts a deleted view back where it was, for undo. */
export function restoreView(saved: SavedView, index: number): void {
  const views = getSavedViews().filter((candidate) => candidate.id !== saved.id);
  writeViews(views.toSpliced(Math.min(index, views.length), 0, saved));
}
