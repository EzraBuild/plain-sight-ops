/**
 * Ctrl+K (Cmd+K on a Mac) command palette: find an incident, act on the one
 * that's open, apply a view, go somewhere or switch theme.
 *
 * cmdk provides the combobox and listbox semantics and arrow-key movement.
 * Filtering is done here rather than by cmdk's fuzzy matcher: incident
 * results already come filtered from the API, and plain word matching keeps
 * the commands predictable.
 */
import * as Dialog from '@radix-ui/react-dialog';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  CornerDownLeft,
  FilePlus,
  Keyboard,
  Link2,
  List,
  Monitor,
  MessageSquarePlus,
  Moon,
  Search,
  Sun,
  UserMinus,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { useLocation, useMatch, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { fetchIncidents } from '@/api/endpoints';
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import { useAnnounce } from '@/components/announcer';
import { THEMES, useTheme, type Theme } from '@/components/theme';
import { buttonClasses } from '@/components/ui/button';
import { Spinner } from '@/components/ui/feedback';
import { Kbd } from '@/components/ui/kbd';
import { STATUS_TRANSITIONS } from '@/domain/incident';
import { useAssignIncident, useUpdateIncidentStatus } from '@/features/incidents/api/mutations';
import { useIncidentDetail } from '@/features/incidents/api/queries';
import { incidentKeys } from '@/features/incidents/api/query-keys';
import { StatusBadge } from '@/features/incidents/components/badges';
import { STATUS_LABELS, transitionHotkey, transitionLabel } from '@/features/incidents/labels';
import { SUGGESTED_VIEWS, useSavedViews, viewSearch } from '@/features/incidents/list/saved-views';
import { usePermissions } from '@/features/session/session';
import { openShortcutsHelp } from '@/features/shortcuts/shortcuts-dialog';
import { describeView } from '@/features/incidents/list/views-menu';
import { cn } from '@/lib/cn';
import { focusedElement, restoreFocus } from '@/lib/focus';
import { useDebouncedValue } from '@/lib/hooks';
import { modifierKeyLabel, useSingleKeyShortcuts } from '@/lib/hotkeys';
import { CURRENT_USER } from '@/lib/session';

const SEARCH_DEBOUNCE_MS = 200;
const MAX_INCIDENT_RESULTS = 10;


/** True when every word typed appears in the label or one of the keywords. */
export function matchesSearch(search: string, label: string, keywords: readonly string[] = []): boolean {
  const haystack = [label, ...keywords].join(' ').toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

interface PaletteCommand {
  id: string;
  label: string;
  hint?: string;
  keywords?: string[];
  icon: LucideIcon;
  checked?: boolean;
  /** Single-key shortcut that does the same, shown as a hint. */
  shortcut?: string;
  run: () => void;
}

function Item({ value, onSelect, children }: { value: string; onSelect: () => void; children: ReactNode }) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground select-none data-[selected=true]:bg-accent"
    >
      {children}
    </Command.Item>
  );
}

const headingClasses =
  '[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:uppercase';

function CommandGroup({ heading, search, commands }: { heading: string; search: string; commands: PaletteCommand[] }) {
  const shortcutsOn = useSingleKeyShortcuts();
  const visible = commands.filter((command) => matchesSearch(search, command.label, command.keywords));
  if (!visible.length) return null;
  return (
    <Command.Group heading={heading} className={headingClasses}>
      {visible.map(({ id, label, hint, icon: Icon, checked, shortcut, run }) => (
        <Item key={id} value={id} onSelect={run}>
          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="shrink-0">{label}</span>
          {hint && <span className="min-w-0 truncate text-xs text-muted-foreground">{hint}</span>}
          {checked && (
            <>
              <Check className="ml-auto size-4 shrink-0" aria-hidden />
              <span className="sr-only"> (current)</span>
            </>
          )}
          {shortcut && shortcutsOn && (
            <Kbd className={cn(!checked && 'ml-auto')}>
              <span className="sr-only">Shortcut </span>
              {shortcut}
            </Kbd>
          )}
        </Item>
      ))}
    </Command.Group>
  );
}

/**
 * Incidents matching what was typed, searched on the server like the list's
 * search box, then a command to run the same search on the full list. They
 * come after the commands, so a command that matches stays the first choice.
 */
function IncidentResults({
  search,
  onOpen,
  onSearchList,
}: {
  search: string;
  onOpen: (id: string) => void;
  onSearchList: (term: string) => void;
}) {
  const term = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);
  const query = { ...DEFAULT_LIST_QUERY, q: term, pageSize: MAX_INCIDENT_RESULTS };
  const results = useQuery({
    // Shares the list's cache: the same search typed in either place is fetched once.
    queryKey: incidentKeys.list(query),
    queryFn: ({ signal }) => fetchIncidents(query, signal),
    enabled: term.length > 0,
    placeholderData: keepPreviousData,
  });

  if (!search.trim()) return null;
  if (results.isPending || (results.isFetching && !results.data?.items.length)) {
    return (
      <Command.Loading label="Searching incidents">
        <p className="flex items-center gap-2 px-2.5 py-2 text-sm text-muted-foreground">
          <Spinner className="size-3.5" />
          Searching incidents
        </p>
      </Command.Loading>
    );
  }
  return (
    <Command.Group heading="Incidents" className={headingClasses}>
      {results.data?.items.map((incident) => (
        <Item key={incident.id} value={`incident-${incident.id}`} onSelect={() => onOpen(incident.id)}>
          <span className="w-16 shrink-0 font-mono text-xs text-muted-foreground">{incident.id}</span>
          <span className="min-w-0 flex-1 truncate">{incident.title}</span>
          <StatusBadge status={incident.status} />
        </Item>
      ))}
      <Item value="search-list" onSelect={() => onSearchList(search.trim())}>
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 truncate">Search the list for &quot;{search.trim()}&quot;</span>
      </Item>
    </Command.Group>
  );
}

/** Actions for the incident open in the detail panel. */
function OpenIncidentCommands({
  incidentId,
  search,
  close,
  focusAfterClose,
}: {
  incidentId: string;
  search: string;
  close: () => void;
  focusAfterClose: (elementId: string) => void;
}) {
  const { data: incident } = useIncidentDetail(incidentId);
  const updateStatus = useUpdateIncidentStatus(incidentId);
  const assign = useAssignIncident(incidentId);
  const announce = useAnnounce();
  const permissions = usePermissions();
  if (!incident) return null;

  // The palette closes before the change is saved, and a mutate() callback
  // doesn't run once its component has unmounted, so wait on the promise.
  // Failures already show a toast through the mutation's errorTitle.
  const afterSave = (saving: Promise<unknown>, message: string) =>
    void saving.then(
      () => announce(message),
      () => undefined,
    );

  const commands: PaletteCommand[] = [
    ...(permissions.canChangeStatusFrom(incident.status) ? STATUS_TRANSITIONS[incident.status] : []).map((status) => ({
      id: `status-${status}`,
      label: transitionLabel(incident.status, status),
      hint: `Move to ${STATUS_LABELS[status]}`,
      keywords: ['status', STATUS_LABELS[status]],
      icon: CornerDownLeft,
      shortcut: transitionHotkey(incident.status, status).toUpperCase(),
      run: () => {
        close();
        afterSave(updateStatus.mutateAsync({ status }), `Status changed to ${STATUS_LABELS[status]}.`);
      },
    })),
    ...(incident.assignee?.id === CURRENT_USER.id || !permissions.canAssignTo(CURRENT_USER.id)
      ? []
      : [
          {
            id: 'assign-me',
            label: 'Assign to me',
            keywords: ['assignee', 'take', 'own'],
            icon: UserPlus,
            shortcut: 'M',
            run: () => {
              close();
              afterSave(assign.mutateAsync({ assignee: CURRENT_USER }), 'Assigned to you.');
            },
          },
        ]),
    ...(incident.assignee && permissions.canAssignTo(null)
      ? [
          {
            id: 'unassign',
            label: 'Unassign',
            keywords: ['assignee', 'remove'],
            icon: UserMinus,
            run: () => {
              close();
              afterSave(assign.mutateAsync({ assignee: null }), 'Incident unassigned.');
            },
          },
        ]
      : []),
    ...(permissions.canAddNote
      ? [
          {
            id: 'add-note',
            label: 'Add a note',
            keywords: ['comment', 'write', 'update'],
            icon: MessageSquarePlus,
            shortcut: 'N',
            run: () => focusAfterClose(`note-${incident.id}`),
          },
        ]
      : []),
    {
      id: 'copy-link',
      label: 'Copy link',
      keywords: ['share', 'url', 'clipboard'],
      icon: Link2,
      run: () => {
        close();
        const url = new URL(`/incidents/${incident.id}`, window.location.origin).toString();
        navigator.clipboard.writeText(url).then(
          () => toast.success('Link copied'),
          () => toast.error("Couldn't copy the link"),
        );
      },
    },
  ];

  return <CommandGroup heading={`Incident ${incident.id}`} search={search} commands={commands} />;
}

const THEME_COMMANDS: Record<Theme, { label: string; icon: LucideIcon }> = {
  light: { label: 'Light theme', icon: Sun },
  dark: { label: 'Dark theme', icon: Moon },
  system: { label: 'System theme', icon: Monitor },
};

function PaletteContent({
  close,
  focusAfterClose,
  runAfterClose,
}: {
  close: () => void;
  focusAfterClose: (elementId: string) => void;
  runAfterClose: (action: () => void) => void;
}) {
  const [search, setSearch] = useState('');
  const navigate = useNavigate();
  const { pathname, search: locationSearch } = useLocation();
  const { theme, setTheme } = useTheme();
  const savedViews = useSavedViews();
  const permissions = usePermissions();
  const matchedId = useMatch('/incidents/:incidentId')?.params.incidentId;
  const openIncidentId = matchedId === 'new' ? undefined : matchedId;

  // Opening an incident from the list keeps the list's filters behind the panel.
  const onList = pathname === '/incidents' || openIncidentId !== undefined;
  const listSearch = onList ? locationSearch : '';

  const go = (to: { pathname: string; search?: string }) => {
    close();
    void navigate(to);
  };

  const views = [...SUGGESTED_VIEWS, ...savedViews].map(
    (view): PaletteCommand => ({
      id: `view-${view.id}`,
      label: view.name,
      hint: describeView(view.query),
      keywords: ['view', 'filter'],
      icon: Bookmark,
      run: () => go({ pathname: '/incidents', search: viewSearch(view.query) }),
    }),
  );

  const places: PaletteCommand[] = [
    {
      id: 'go-incidents',
      label: 'Incident list',
      keywords: ['go', 'home', 'all'],
      icon: List,
      run: () => go({ pathname: '/incidents', search: listSearch }),
    },
    ...(permissions.canCreate
      ? [
          {
            id: 'go-new',
            label: 'Report a new incident',
            keywords: ['go', 'create', 'add', 'new'],
            icon: FilePlus,
            shortcut: 'C',
            run: () => go({ pathname: '/incidents/new', search: listSearch }),
          },
        ]
      : []),
  ];

  places.push({
    id: 'shortcuts',
    label: 'Keyboard shortcuts',
    keywords: ['keys', 'hotkeys', 'help'],
    icon: Keyboard,
    shortcut: '?',
    // After the palette has closed and handed focus back, so the help dialog returns it to the same place.
    run: () => runAfterClose(openShortcutsHelp),
  });

  const themes = THEMES.map(
    (value): PaletteCommand => ({
      id: `theme-${value}`,
      label: THEME_COMMANDS[value].label,
      keywords: ['theme', 'appearance', 'mode', 'color'],
      icon: THEME_COMMANDS[value].icon,
      checked: theme === value,
      run: () => {
        close();
        setTheme(value);
      },
    }),
  );

  return (
    <Command label="Command palette" shouldFilter={false} loop className="flex max-h-[min(32rem,70vh)] flex-col">
      <div className="flex items-center gap-2 border-b px-3">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <Command.Input
          value={search}
          onValueChange={setSearch}
          placeholder="Search incidents or type a command"
          className="h-12 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
      </div>
      <Command.List label="Commands and incidents" className="min-h-0 flex-1 overflow-y-auto p-1.5">
        <Command.Empty className="px-2.5 py-6 text-center text-sm text-muted-foreground">
          No matching incidents or commands.
        </Command.Empty>
        {openIncidentId && (
          <OpenIncidentCommands
            incidentId={openIncidentId}
            search={search}
            close={close}
            focusAfterClose={focusAfterClose}
          />
        )}
        <CommandGroup heading="Go to" search={search} commands={places} />
        <CommandGroup heading="Views" search={search} commands={views} />
        <CommandGroup heading="Theme" search={search} commands={themes} />
        <IncidentResults
          search={search}
          onOpen={(id) => go({ pathname: `/incidents/${id}`, search: listSearch })}
          onSearchList={(term) => go({ pathname: '/incidents', search: new URLSearchParams({ q: term }).toString() })}
        />
      </Command.List>
      <div className="hidden items-center gap-4 border-t px-3 py-2 text-xs text-muted-foreground sm:flex">
        <span className="inline-flex items-center gap-1.5">
          <Kbd>
            <ArrowUp className="size-3" aria-label="Up" />
          </Kbd>
          <Kbd>
            <ArrowDown className="size-3" aria-label="Down" />
          </Kbd>
          to move
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Kbd>Enter</Kbd>
          to run
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Kbd>Esc</Kbd>
          to close
        </span>
      </div>
    </Command>
  );
}


export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [modifier] = useState(modifierKeyLabel);
  // Set when a command wants focus somewhere specific once the palette has closed.
  const focusTarget = useRef<string | null>(null);
  // Where focus was when the palette opened: with Ctrl+K that isn't the trigger button.
  const opener = useRef<HTMLElement | null>(null);
  const afterClose = useRef<(() => void) | null>(null);

  const changeOpen = (next: boolean) => {
    if (next) opener.current = focusedElement();
    setOpen(next);
  };

  const toggle = useEffectEvent(() => changeOpen(!open));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const close = () => setOpen(false);

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger
        aria-label="Search or run a command"
        aria-keyshortcuts="Control+K Meta+K"
        className={buttonClasses({ size: 'sm', className: 'gap-2 px-2 text-muted-foreground sm:w-44 sm:pr-1.5 sm:pl-3' })}
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="hidden sm:inline">Search</span>
        <span className="ml-auto hidden items-center gap-1 sm:inline-flex" aria-hidden>
          <Kbd>{modifier}</Kbd>
          <Kbd>K</Kbd>
        </span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-overlay motion-safe:animate-fade-in" />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            const targetId = focusTarget.current;
            focusTarget.current = null;
            const target = targetId ? document.getElementById(targetId) : null;
            const back = opener.current;
            opener.current = null;
            if (target) {
              event.preventDefault();
              target.focus();
            } else if (restoreFocus(back)) {
              event.preventDefault();
            }
            const next = afterClose.current;
            afterClose.current = null;
            next?.();
          }}
          className="fixed top-[12vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-lg border bg-popover text-foreground shadow-2xl shadow-black/20 motion-safe:animate-fade-in"
        >
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <PaletteContent
            close={close}
            focusAfterClose={(elementId) => {
              focusTarget.current = elementId;
              close();
            }}
            runAfterClose={(action) => {
              afterClose.current = action;
              close();
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
