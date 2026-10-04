import * as Popover from '@radix-ui/react-popover';
import { Bookmark, Check, ChevronDown, Trash2 } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import { Button, focusRing, IconButton } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/feedback';
import { FieldError, Input, Label } from '@/components/ui/form-controls';
import { cn } from '@/lib/cn';
import { formatTimeRange } from '@/lib/format';
import { SEVERITY_LABELS, SORT_FIELD_LABELS, sortOrderLabel, STATUS_LABELS } from '../labels';
import {
  deleteView,
  isSameView,
  restoreView,
  saveView,
  SUGGESTED_VIEWS,
  useSavedViews,
  VIEW_NAME_MAX_LENGTH,
  type SavedView,
  type ViewQuery,
} from './saved-views';

/** One line saying what a view shows, e.g. "Triggered, Critical, payments-api". */
export function describeView(query: ViewQuery): string {
  const parts = [
    ...(query.q ? [`"${query.q}"`] : []),
    ...query.status.map((status) => STATUS_LABELS[status]),
    ...query.severity.map((severity) => SEVERITY_LABELS[severity]),
    ...query.service,
    ...(query.createdFrom || query.createdTo ? [`created ${formatTimeRange(query.createdFrom, query.createdTo)}`] : []),
  ];
  const isDefaultSort = query.sort === DEFAULT_LIST_QUERY.sort && query.order === DEFAULT_LIST_QUERY.order;
  const filters = parts.length ? parts.join(', ') : 'No filters';
  if (isDefaultSort) return filters;
  return `${filters}. ${SORT_FIELD_LABELS[query.sort]}, ${sortOrderLabel(query.sort, query.order)}`;
}

function ViewButton({ view, isActive, onApply }: { view: SavedView; isActive: boolean; onApply: () => void }) {
  const summaryId = useId();
  const summary = describeView(view.query);
  return (
    <button
      type="button"
      data-view-button=""
      aria-label={view.name}
      aria-describedby={summaryId}
      aria-current={isActive ? 'true' : undefined}
      onClick={onApply}
      className={cn('flex min-w-0 flex-1 items-start gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-accent', focusRing)}
    >
      <Check className={cn('mt-0.5 size-4 shrink-0', !isActive && 'invisible')} aria-hidden />
      <span className="min-w-0">
        <span className="block truncate text-sm text-foreground">{view.name}</span>
        <span id={summaryId} title={summary} className="block truncate text-xs text-muted-foreground">
          {summary}
        </span>
      </span>
    </button>
  );
}

interface ViewsMenuProps {
  query: ViewQuery;
  onApply: (query: ViewQuery) => void;
}

/** Suggested views, your saved views, and a form to save the current filters as a new one. */
export function ViewsMenu({ query, onApply }: ViewsMenuProps) {
  const savedViews = useSavedViews();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const nameId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const savedListRef = useRef<HTMLUListElement>(null);
  const focusAfterDelete = useRef<number | null>(null);

  const activeView = [...SUGGESTED_VIEWS, ...savedViews].find((view) => isSameView(view.query, query));

  // Deleting a view removes the focused button. Move focus to the view that
  // took its place, or to the name field when none are left.
  useLayoutEffect(() => {
    const index = focusAfterDelete.current;
    if (index === null) return;
    focusAfterDelete.current = null;
    const buttons = savedListRef.current?.querySelectorAll<HTMLButtonElement>('[data-view-button]');
    const next = buttons?.[Math.min(index, buttons.length - 1)];
    (next ?? nameInputRef.current)?.focus();
  }, [savedViews.length]);

  const apply = (view: SavedView) => {
    onApply(view.query);
    setOpen(false);
  };

  const onSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = saveView(name, query);
    if (!result.ok) {
      setError(result.error);
      nameInputRef.current?.focus();
      return;
    }
    setError(undefined);
    setName('');
    toast.success(result.replaced ? `Updated the view "${result.view.name}"` : `Saved the view "${result.view.name}"`);
  };

  const onDelete = (view: SavedView, index: number) => {
    focusAfterDelete.current = index;
    deleteView(view.id);
    toast(`Deleted the view "${view.name}"`, {
      action: { label: 'Undo', onClick: () => restoreView(view, index) },
    });
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(undefined);
      }}
    >
      <Popover.Trigger asChild>
        <Button aria-label={activeView ? `Views, showing ${activeView.name}` : 'Views'} className="max-w-60 min-w-0 shrink">
          <Bookmark className="size-4 text-muted-foreground" aria-hidden />
          <span className="truncate">{activeView?.name ?? 'Views'}</span>
          <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          aria-label="Views"
          className="z-30 w-80 max-w-[calc(100vw-2rem)] rounded-lg border bg-popover p-1.5 text-foreground shadow-lg shadow-black/5 motion-safe:animate-fade-in"
        >
          <div className="max-h-[min(24rem,60vh)] overflow-y-auto">
            <Eyebrow as="h2" className="px-2 pt-1 pb-1.5">
              Suggested
            </Eyebrow>
            <ul aria-label="Suggested views">
              {SUGGESTED_VIEWS.map((view) => (
                <li key={view.id} className="flex">
                  <ViewButton view={view} isActive={view === activeView} onApply={() => apply(view)} />
                </li>
              ))}
            </ul>

            <Eyebrow as="h2" className="mt-2 border-t px-2 pt-3 pb-1.5">
              Your views
            </Eyebrow>
            {savedViews.length ? (
              <ul ref={savedListRef} aria-label="Your views">
                {savedViews.map((view, index) => (
                  <li key={view.id} className="flex items-center gap-1">
                    <ViewButton view={view} isActive={view === activeView} onApply={() => apply(view)} />
                    <IconButton
                      label={`Delete the view ${view.name}`}
                      onClick={() => onDelete(view, index)}
                      className="size-8 text-muted-foreground hover:text-foreground"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </IconButton>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-2 pb-1 text-xs text-muted-foreground">
                Save the filters you use often to get back to them in one click.
              </p>
            )}
          </div>

          <form onSubmit={onSave} noValidate className="mt-2 border-t px-2 pt-3 pb-1.5">
            <Label htmlFor={nameId} className="text-xs">
              Save current view as
            </Label>
            <div className="mt-1.5 flex gap-2">
              <Input
                ref={nameInputRef}
                id={nameId}
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={VIEW_NAME_MAX_LENGTH}
                placeholder="e.g. My payments triage"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${nameId}-error` : undefined}
                className="h-8"
              />
              <Button type="submit" size="sm">
                Save
              </Button>
            </div>
            <FieldError id={`${nameId}-error`}>{error}</FieldError>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
