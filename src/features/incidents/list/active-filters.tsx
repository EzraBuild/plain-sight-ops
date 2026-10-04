import { X } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { IncidentListQuery } from '@/api/list-query';
import { Button, focusRing } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { formatTimeRange } from '@/lib/format';
import { SEVERITY_LABELS, STATUS_LABELS } from '../labels';
import { SEARCH_INPUT_ID } from './search-field';
import { CLEARED_FILTERS, type ListQueryUpdate } from './use-list-query';

interface Chip {
  key: string;
  label: string;
  remove: ListQueryUpdate;
}

function chipsFor(query: IncidentListQuery): Chip[] {
  return [
    ...(query.q ? [{ key: 'q', label: `Search: ${query.q}`, remove: { q: '' } }] : []),
    ...query.status.map((status) => ({
      key: `status-${status}`,
      label: `Status: ${STATUS_LABELS[status]}`,
      remove: { status: query.status.filter((s) => s !== status) },
    })),
    ...query.severity.map((severity) => ({
      key: `severity-${severity}`,
      label: `Severity: ${SEVERITY_LABELS[severity]}`,
      remove: { severity: query.severity.filter((s) => s !== severity) },
    })),
    ...query.service.map((service) => ({
      key: `service-${service}`,
      label: `Service: ${service}`,
      remove: { service: query.service.filter((s) => s !== service) },
    })),
    ...(query.createdFrom || query.createdTo
      ? [
          {
            key: 'created',
            label: `Created: ${formatTimeRange(query.createdFrom, query.createdTo)}`,
            remove: { createdFrom: '', createdTo: '' },
          },
        ]
      : []),
  ];
}

const focusSearch = () => document.getElementById(SEARCH_INPUT_ID)?.focus();

export function ActiveFilters({
  query,
  onChange,
}: {
  query: IncidentListQuery;
  onChange: (update: ListQueryUpdate) => void;
}) {
  const chips = chipsFor(query);
  const listRef = useRef<HTMLUListElement>(null);
  const focusAfterRemoval = useRef<number | null>(null);

  // Removing a chip removes the focused button. Move focus to the chip that
  // took its place so keyboard users don't get sent back to the top.
  useLayoutEffect(() => {
    const index = focusAfterRemoval.current;
    if (index === null) return;
    focusAfterRemoval.current = null;
    const buttons = listRef.current?.querySelectorAll('button');
    if (buttons?.length) buttons[Math.min(index, buttons.length - 1)]?.focus();
  }, [chips.length]);

  if (!chips.length) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <ul ref={listRef} aria-label="Active filters" className="flex flex-wrap gap-2">
        {chips.map((chip, index) => (
          <li key={chip.key}>
            <button
              type="button"
              aria-label={`Remove filter ${chip.label}`}
              onClick={() => {
                if (chips.length === 1) focusSearch();
                else focusAfterRemoval.current = index;
                onChange(chip.remove);
              }}
              className={cn(
                'inline-flex max-w-xs items-center gap-1.5 rounded-sm border bg-background py-1 pr-1.5 pl-2.5 text-xs font-medium text-foreground hover:bg-accent',
                focusRing,
              )}
            >
              <span className="truncate">{chip.label}</span>
              <X className="size-3.5 shrink-0" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          focusSearch();
          onChange(CLEARED_FILTERS);
        }}
      >
        Clear all
      </Button>
    </div>
  );
}
