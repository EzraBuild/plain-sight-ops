import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { Fragment, useId, useSyncExternalStore } from 'react';
import { focusRing, IconButton } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/feedback';
import { Kbd } from '@/components/ui/kbd';
import { cn } from '@/lib/cn';
import { focusedElement, restoreFocus } from '@/lib/focus';
import { modifierKeyLabel, setSingleKeyShortcuts, useHotkeys, useSingleKeyShortcuts } from '@/lib/hotkeys';

interface Shortcut {
  keys: string[];
  label: string;
  /** Uses a modifier or only works on a focused control, so the single-key switch doesn't affect it. */
  alwaysOn?: boolean;
}

const SHORTCUT_GROUPS: { title: string; shortcuts: Shortcut[] }[] = [
  {
    title: 'Anywhere',
    shortcuts: [
      { keys: [modifierKeyLabel(), 'K'], label: 'Search or run a command', alwaysOn: true },
      { keys: ['?'], label: 'Show these shortcuts' },
      { keys: ['/'], label: 'Search the list' },
      { keys: ['C'], label: 'Report a new incident' },
    ],
  },
  {
    title: 'Incident list',
    shortcuts: [
      { keys: ['J'], label: 'Next incident' },
      { keys: ['K'], label: 'Previous incident' },
      { keys: ['Enter'], label: 'Open the focused incident', alwaysOn: true },
      { keys: ['X'], label: 'Select the focused incident', alwaysOn: true },
    ],
  },
  {
    title: 'Open incident',
    shortcuts: [
      { keys: ['A'], label: 'Acknowledge' },
      { keys: ['I'], label: 'Start investigating' },
      { keys: ['R'], label: 'Resolve' },
      { keys: ['O'], label: 'Reopen' },
      { keys: ['M'], label: 'Assign to me' },
      { keys: ['N'], label: 'Add a note' },
      { keys: ['Esc'], label: 'Close', alwaysOn: true },
    ],
  },
];

// Open state lives outside React so the command palette can open the dialog too.
let isOpen = false;
// Opened by a key, so there's no trigger for Radix to return focus to: remember where the user was.
let opener: HTMLElement | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
function setOpen(open: boolean) {
  if (open && !isOpen) opener = focusedElement();
  isOpen = open;
  for (const listener of listeners) listener();
}

export const openShortcutsHelp = () => setOpen(true);

/** The "?" dialog: every shortcut, and the switch that turns single-key shortcuts off. */
export function ShortcutsDialog() {
  const open = useSyncExternalStore(subscribe, () => isOpen);
  const singleKey = useSingleKeyShortcuts();
  const toggleId = useId();
  useHotkeys({ '?': openShortcutsHelp }, { scope: 'anywhere' });

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-overlay motion-safe:animate-fade-in" />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            const back = opener;
            opener = null;
            if (restoreFocus(back)) event.preventDefault();
          }}
          className="fixed top-[8vh] left-1/2 z-50 flex max-h-[84vh] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 flex-col rounded-lg border bg-popover text-foreground shadow-2xl shadow-black/20 motion-safe:animate-fade-in"
        >
          <header className="flex items-center justify-between gap-3 border-b px-5 py-3">
            <Dialog.Title className="text-base font-medium tracking-tight">Keyboard shortcuts</Dialog.Title>
            <Dialog.Close asChild>
              <IconButton label="Close">
                <X className="size-4" aria-hidden />
              </IconButton>
            </Dialog.Close>
          </header>

          <div className="grid gap-x-8 gap-y-5 overflow-y-auto px-5 py-4 sm:grid-cols-2">
            {SHORTCUT_GROUPS.map((group) => (
              <section key={group.title} className={cn(group.title === 'Open incident' && 'sm:col-span-2')}>
                <Eyebrow as="h3">{group.title}</Eyebrow>
                <dl
                  className={cn(
                    'mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm',
                    group.title === 'Open incident' && 'sm:grid-cols-[1fr_auto_1fr_auto]',
                  )}
                >
                  {group.shortcuts.map((shortcut) => (
                    <Fragment key={shortcut.label}>
                      <dt className={cn(!shortcut.alwaysOn && !singleKey && 'text-muted-foreground line-through')}>
                        {shortcut.label}
                      </dt>
                      <dd className="flex justify-end gap-1">
                        {shortcut.keys.map((key) => (
                          <Kbd key={key}>{key}</Kbd>
                        ))}
                      </dd>
                    </Fragment>
                  ))}
                </dl>
              </section>
            ))}
          </div>

          <footer className="border-t px-5 py-3">
            <label htmlFor={toggleId} className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input
                id={toggleId}
                type="checkbox"
                checked={singleKey}
                onChange={(event) => setSingleKeyShortcuts(event.target.checked)}
                aria-describedby={`${toggleId}-hint`}
                className={cn('mt-0.5 size-4 accent-primary', focusRing)}
              />
              <span>
                Single-key shortcuts
                <span id={`${toggleId}-hint`} className="mt-0.5 block text-xs text-muted-foreground">
                  Turn these off if they get in the way of speech input or other tools. The ones with a modifier or
                  on a focused control keep working.
                </span>
              </span>
            </label>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
