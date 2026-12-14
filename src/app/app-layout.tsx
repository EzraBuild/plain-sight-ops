import { lazy, Suspense } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Toaster } from 'sonner';
import { AnnouncerProvider } from '@/components/announcer';
import { LogoMark } from '@/components/logo';
import { ModeToggle } from '@/components/mode-toggle';
import { useTheme } from '@/components/theme';
import { focusRing } from '@/components/ui/button';
import { CriticalIncidentAlerts, DesktopAlertsToggle } from '@/features/alerts/desktop-alerts';
import { CommandPalette } from '@/features/command-palette/command-palette';
import { OfflineBanner } from '@/features/connection/offline-banner';
import type { LiveStatus } from '@/features/incidents/api/realtime';
import { LiveUpdatesProvider, useLiveUpdates } from '@/features/incidents/live-updates';
import { SEARCH_INPUT_ID } from '@/features/incidents/list/search-field';
import { ROLE_LABELS, usePermissions, useSession } from '@/features/session/session';
import { ShortcutsDialog } from '@/features/shortcuts/shortcuts-dialog';
import { cn } from '@/lib/cn';
import { useHotkeys } from '@/lib/hotkeys';

const MOCKS_ENABLED = import.meta.env.VITE_ENABLE_MOCKS !== 'false';
const MockControls = lazy(() => import('./dev/mock-controls').then((module) => ({ default: module.MockControls })));

const LIVE_STATUS: Record<Exclude<LiveStatus, 'unsupported'>, { label: string; dot: string }> = {
  connecting: { label: 'Connecting', dot: 'bg-neutral-400' },
  live: { label: 'Live', dot: 'bg-emerald-500' },
  reconnecting: { label: 'Reconnecting', dot: 'bg-amber-500' },
  offline: { label: 'Offline', dot: 'bg-red-500' },
};

function LiveIndicator() {
  const { status } = useLiveUpdates();
  if (status === 'unsupported') return null;
  const { label, dot } = LIVE_STATUS[status];
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
      <span className={cn('size-2 rounded-full', dot)} aria-hidden />
      <span className="sr-only">Real-time updates:</span>
      {label}
    </span>
  );
}

/** The signed-in role, so it's clear why some controls are missing. Hidden on phones for space. */
function RoleBadge() {
  const { data } = useSession();
  if (!data) return null;
  return (
    <span className="hidden items-center rounded-sm border px-1.5 py-0.5 font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase sm:inline-flex">
      <span className="sr-only">Signed in as</span>
      {ROLE_LABELS[data.role]}
    </span>
  );
}

/** "/" searches the list and "C" reports an incident, from any page. */
function GlobalShortcuts() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { canCreate } = usePermissions();
  useHotkeys({
    '/': () => document.getElementById(SEARCH_INPUT_ID)?.focus(),
    c: () => {
      if (!canCreate || pathname === '/incidents/new') return;
      // From the list, keep its filters for when the form is closed.
      void navigate({ pathname: '/incidents/new', search: pathname.startsWith('/incidents') ? search : '' });
    },
  });
  return <ShortcutsDialog />;
}

export function AppLayout() {
  const { resolvedTheme } = useTheme();
  return (
    <AnnouncerProvider>
      <LiveUpdatesProvider>
        <div className="flex min-h-dvh flex-col">
          <a
            href="#main-content"
            className="sr-only rounded-md border bg-background px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
          >
            Skip to main content
          </a>
          <header className="border-b bg-background">
            <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6">
              <Link
                to="/incidents"
                className={cn('flex items-center gap-2 rounded-sm font-medium text-foreground', focusRing)}
              >
                <LogoMark className="size-5" />
                {/* Just the mark on phones, where the header is short of room. */}
                <span className="sr-only sm:not-sr-only">Plain Sight Ops</span>
              </Link>
              <nav aria-label="Main">
                <NavLink
                  to="/incidents"
                  className={({ isActive }) =>
                    cn(
                      'rounded-md px-2.5 py-1.5 text-sm font-medium',
                      isActive ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground',
                      focusRing,
                    )
                  }
                >
                  Incidents
                </NavLink>
              </nav>
              <div className="ml-auto flex items-center gap-3">
                <CommandPalette />
                {MOCKS_ENABLED && (
                  <Suspense fallback={null}>
                    <MockControls />
                  </Suspense>
                )}
                <DesktopAlertsToggle />
                <LiveIndicator />
                <RoleBadge />
                <ModeToggle />
              </div>
            </div>
          </header>
          <OfflineBanner />
          <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 focus:outline-none sm:px-6">
            <Outlet />
          </main>
          <GlobalShortcuts />
          <CriticalIncidentAlerts />
          <Toaster position="bottom-right" theme={resolvedTheme} richColors closeButton />
        </div>
      </LiveUpdatesProvider>
    </AnnouncerProvider>
  );
}
