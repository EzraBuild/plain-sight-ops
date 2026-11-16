import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchIncident } from '@/api/endpoints';
import type { Incident } from '@/api/schemas';
import { CURRENT_USER } from '@/lib/session';
import { FakeEventSource } from '@/test/fake-event-source';
import { renderApp } from '@/test/render-app';

class FakeNotification {
  static permission: NotificationPermission = 'default';
  static answer: NotificationPermission = 'granted';
  static shown: FakeNotification[] = [];
  static requestPermission = vi.fn(() => {
    FakeNotification.permission = FakeNotification.answer;
    return Promise.resolve(FakeNotification.answer);
  });
  onclick: (() => void) | null = null;
  close = vi.fn();
  constructor(
    readonly title: string,
    readonly options: NotificationOptions,
  ) {
    FakeNotification.shown.push(this);
  }
}

const ALERTING = { id: 'usr-alerting', name: 'Plain Sight Ops Alerting', email: 'alerts@example.com' };
let visibility: DocumentVisibilityState = 'visible';

beforeEach(() => {
  FakeNotification.permission = 'default';
  FakeNotification.answer = 'granted';
  FakeNotification.shown = [];
  FakeNotification.requestPermission.mockClear();
  vi.stubGlobal('Notification', FakeNotification);
  vi.stubGlobal('EventSource', FakeEventSource);
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
});

afterEach(() => {
  FakeEventSource.current = undefined;
});

async function criticalIncident(): Promise<Incident> {
  const incident = await fetchIncident('INC-1042');
  return { ...incident, id: 'INC-9001', title: 'Checkout is down', severity: 'critical' };
}

async function turnOnAlerts(user: ReturnType<typeof renderApp>['user']) {
  await user.click(await screen.findByRole('button', { name: 'Turn on alerts for new critical incidents' }));
  expect(await screen.findByRole('button', { name: 'Turn off alerts for new critical incidents' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
}

describe('alerts for new critical incidents', () => {
  it('asks for permission once, then shows a system notification while the tab is in the background', async () => {
    const incident = await criticalIncident();
    const { user, currentUrl } = renderApp();
    await turnOnAlerts(user);
    expect(FakeNotification.requestPermission).toHaveBeenCalledTimes(1);

    visibility = 'hidden';
    FakeEventSource.emit({ type: 'incident.created', actor: ALERTING, incident });

    expect(FakeNotification.shown).toHaveLength(1);
    expect(FakeNotification.shown[0]?.title).toBe('New critical incident: INC-9001');
    expect(FakeNotification.shown[0]?.options.body).toBe('Checkout is down');

    FakeNotification.shown[0]?.onclick?.();
    await waitFor(() => expect(currentUrl()).toBe('/incidents/INC-9001'));
  });

  it('uses a toast instead while the tab is open, and ignores other incidents and your own', async () => {
    const incident = await criticalIncident();
    const { user } = renderApp();
    await turnOnAlerts(user);

    FakeEventSource.emit({ type: 'incident.created', actor: ALERTING, incident: { ...incident, id: 'INC-9002', severity: 'high' } });
    FakeEventSource.emit({ type: 'incident.created', actor: CURRENT_USER, incident: { ...incident, id: 'INC-9003' } });
    FakeEventSource.emit({ type: 'incident.created', actor: ALERTING, incident });

    expect(await screen.findByText('New critical incident: INC-9001')).toBeInTheDocument();
    // The activity feed lists them too, so look for alerts specifically.
    expect(screen.queryByText(/^New critical incident: INC-900[23]$/)).not.toBeInTheDocument();
    expect(FakeNotification.shown).toHaveLength(0);
  });

  it('stays off, and explains why, when the browser blocks notifications', async () => {
    FakeNotification.answer = 'denied';
    const incident = await criticalIncident();
    const { user } = renderApp();

    await user.click(await screen.findByRole('button', { name: 'Turn on alerts for new critical incidents' }));

    expect(await screen.findByText('Notifications are blocked for this site')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Turn on alerts for new critical incidents' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    visibility = 'hidden';
    FakeEventSource.emit({ type: 'incident.created', actor: ALERTING, incident });
    expect(FakeNotification.shown).toHaveLength(0);
  });
});
