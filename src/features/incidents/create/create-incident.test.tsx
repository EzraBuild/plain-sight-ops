import { screen, waitFor } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { fetchIncidents } from '@/api/endpoints';
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import { DEFAULT_INCIDENT_COUNT } from '@/mocks/seed';
import { expectNoAxeViolations } from '@/test/axe';
import { server } from '@/test/msw-server';
import { recordRequests, renderApp } from '@/test/render-app';

const TITLE = 'Checkout latency increased';

const field = {
  title: () => screen.getByRole('textbox', { name: 'Title' }),
  description: () => screen.getByRole('textbox', { name: 'Description' }),
  severity: () => screen.getByRole('group', { name: 'Severity' }),
  service: () => screen.getByRole('combobox', { name: 'Service' }),
  submit: () => screen.getByRole('button', { name: 'Create incident' }),
};

async function openForm() {
  const app = renderApp('/incidents/new');
  await screen.findByRole('heading', { name: 'New incident' });
  // Services load separately; wait for the options before picking one.
  await screen.findByRole('option', { name: 'checkout-web' });
  return app;
}

async function fillValidForm(user: UserEvent) {
  await user.type(field.title(), TITLE);
  await user.type(field.description(), 'The 95th percentile latency has exceeded the alert threshold.');
  await user.click(screen.getByRole('radio', { name: /^High/ }));
  await user.selectOptions(field.service(), 'checkout-web');
}

const totalIncidents = async () => (await fetchIncidents(DEFAULT_LIST_QUERY)).total;

describe('create incident form', () => {
  it('links each error to its field and focuses the first invalid one', async () => {
    const { user } = await openForm();

    await user.click(field.submit());

    await waitFor(() => expect(field.title()).toHaveFocus());
    expect(field.title()).toHaveAttribute('aria-invalid', 'true');
    expect(field.title()).toHaveAccessibleDescription(/Title must contain at least 5 characters/);
    expect(field.description()).toHaveAccessibleDescription(/Description must contain at least 20 characters/);
    expect(field.severity()).toHaveAccessibleDescription('Select a severity.');
    expect(field.service()).toHaveAccessibleDescription('Select a service.');
    await expectNoAxeViolations();

    // Fixing the first problem moves focus to the next one on the next submit.
    await user.type(field.title(), TITLE);
    await user.click(field.submit());
    await waitFor(() => expect(field.description()).toHaveFocus());
    expect(field.title()).not.toHaveAttribute('aria-invalid');
  });

  it('creates the incident and opens it', async () => {
    const requests = recordRequests('POST', '/api/incidents');
    const { user, currentUrl } = await openForm();

    await fillValidForm(user);
    await user.click(field.submit());

    expect(await screen.findByRole('dialog', { name: TITLE })).toBeInTheDocument();
    expect(currentUrl()).toBe(`/incidents/INC-${1001 + DEFAULT_INCIDENT_COUNT}`);
    expect(await screen.findByText(`INC-${1001 + DEFAULT_INCIDENT_COUNT} created`)).toBeInTheDocument();
    expect(requests).toHaveLength(1);
    expect(requests[0]?.headers.get('idempotency-key')).toBeTruthy();
  });

  it('sends only one request when submit is clicked twice', async () => {
    server.use(
      http.post('/api/incidents', async () => {
        await delay(300);
      }),
    );
    const requests = recordRequests('POST', '/api/incidents');
    const { user } = await openForm();
    await fillValidForm(user);

    await user.dblClick(field.submit());

    expect(await screen.findByRole('dialog', { name: TITLE })).toBeInTheDocument();
    expect(requests).toHaveLength(1);
    expect(await totalIncidents()).toBe(DEFAULT_INCIDENT_COUNT + 1);
  });

  it('keeps the answers after a server error and retries without creating a duplicate', async () => {
    // Fail the whole first submission: the request and its two automatic retries.
    let failuresLeft = 3;
    server.use(
      http.post('/api/incidents', () => {
        if (failuresLeft-- <= 0) return undefined;
        return HttpResponse.json({ code: 'INTERNAL_ERROR', message: 'Traceback: KeyError in create()' }, { status: 500 });
      }),
    );
    const requests = recordRequests('POST', '/api/incidents');
    const { user } = await openForm();
    await fillValidForm(user);

    await user.click(field.submit());

    const summary = await screen.findByRole('heading', { name: "Couldn't create the incident" });
    await waitFor(() => expect(summary.closest('[tabindex="-1"]')).toHaveFocus());
    expect(screen.queryByText(/Traceback/)).not.toBeInTheDocument();
    expect(field.title()).toHaveValue(TITLE);

    await user.click(field.submit());

    expect(await screen.findByRole('dialog', { name: TITLE })).toBeInTheDocument();
    // Three failed attempts and one success, all carrying the same key.
    expect(requests).toHaveLength(4);
    expect(new Set(requests.map((request) => request.headers.get('idempotency-key'))).size).toBe(1);
    expect(await totalIncidents()).toBe(DEFAULT_INCIDENT_COUNT + 1);
  });

  it('moves focus to a field the server rejects', async () => {
    server.use(
      http.post('/api/incidents', () =>
        HttpResponse.json(
          { code: 'VALIDATION_ERROR', message: 'Invalid', fieldErrors: { service: ['Select a known service.'] } },
          { status: 400 },
        ),
      ),
    );
    const { user } = await openForm();
    await fillValidForm(user);

    await user.click(field.submit());

    await waitFor(() => expect(field.service()).toHaveFocus());
    expect(field.service()).toHaveAccessibleDescription('Select a known service.');
  });
});
