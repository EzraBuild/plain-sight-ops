import * as Popover from '@radix-ui/react-popover';
import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, focusRing } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export interface FilterOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface FilterMenuProps<T extends string> {
  label: string;
  options: readonly FilterOption<T>[];
  selected: readonly T[];
  onChange: (selected: T[]) => void;
  disabled?: boolean;
}

/** Multi-select filter: a popover of native checkboxes inside a labelled fieldset. */
export function FilterMenu<T extends string>({ label, options, selected, onChange, disabled }: FilterMenuProps<T>) {
  const toggle = (value: T, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(value);
    else next.delete(value);
    const known = options.map((option) => option.value);
    // Keep option order stable, and keep values from the URL that aren't options.
    onChange([...known.filter((v) => next.has(v)), ...selected.filter((v) => next.has(v) && !known.includes(v))]);
  };

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button disabled={disabled} aria-label={selected.length ? `${label} filter, ${selected.length} selected` : `${label} filter`}>
          {label}
          {selected.length > 0 && (
            <span className="rounded-full bg-indigo-100 px-1.5 text-xs font-semibold text-indigo-700">
              {selected.length}
            </span>
          )}
          <ChevronDown className="size-4 text-slate-500" aria-hidden />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          className="z-30 w-64 rounded-lg border border-slate-200 bg-white p-2 shadow-lg motion-safe:animate-fade-in"
        >
          <fieldset>
            <legend className="px-2 pt-1 pb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Filter by {label.toLowerCase()}
            </legend>
            <div className="max-h-72 overflow-y-auto">
              {options.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-slate-800 hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(option.value)}
                    onChange={(event) => toggle(option.value, event.target.checked)}
                    className={cn('size-4 rounded border-slate-300 accent-indigo-600', focusRing)}
                  />
                  {option.icon}
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>
          {selected.length > 0 && (
            <div className="mt-1 border-t border-slate-100 pt-1">
              <Button variant="ghost" size="sm" onClick={() => onChange([])}>
                Clear {label.toLowerCase()}
              </Button>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
