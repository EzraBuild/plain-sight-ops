import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fetchIncidents } from '@/api/endpoints';
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import type { Incident } from '@/api/schemas';
import { configureMock } from '@/mocks/settings';
import { expectNoAxeViolations } from '@/test/axe';
import { renderApp } from '@/test/render-app';

async function firstIncident(status: Incident['status']) {
  const { items } = await fetchIncidents({ ...DEFAULT_LIST_QUERY, status: [status], pageSize: 10 });
  const incident = items.find((candidate) => candidate.assignee?.id !== 'usr-current');
  if (!incident) throw new Error(`No ${status} incident in the seed`);
  return incident;
}

async function openIncident(status: Incident['status']) {
  const incident = await firstIncident(status);
  const app = renderApp(`/incidents/${incident.id}`);
  const panel = await screen.findByRole('dialog', { name: incident.title });
  return { ...app, incident, panel };
}

describe('roles', () => {
  it('shows a viewer everything but offers no way to change it', async () => {
    configureMock({ role: 'viewer' });
    const { user, panel } = await openIncident('triggered');

    expect(await within(panel).findByText("Your role can't change the status.")).toBeInTheDocument();
    expect(within(panel).queryByRole('group', { name: 'Change status' })).not.toBeInTheDocument();
    expect(within(panel).getByText("Your role can't change the assignee.")).toBeInTheDocument();
    expect(within(panel).queryByRole('combobox', { name: 'Assignee' })).not.toBeInTheDocument();
    expect(within(panel).getByText('Your role can read notes but not add them.')).toBeInTheDocument();
    expect(within(panel).queryByRole('textbox', { name: 'Add a note' })).not.toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(await screen.findByText(/You have view-only access/)).toBeInTheDocument();
    expect(screen.getByText('Viewer')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New incident' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /^Select/ })).not.toBeInTheDocument();
    await expectNoAxeViolations();
  });

  it('tells a viewer they cannot report incidents instead of showing the form', async () => {
    configureMock({ role: 'viewer' });
    renderApp('/incidents/new');

    expect(await screen.findByRole('heading', { name: "Your role can't report incidents" })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Title' })).not.toBeInTheDocument();
  });

  it('lets a responder work and take an incident, but not assign anyone else', async () => {
    configureMock({ role: 'responder' });
    const { user, panel } = await openIncident('triggered');

    await user.click(await within(panel).findByRole('button', { name: 'Acknowledge' }));
    expect(await screen.findByText('Status changed to Acknowledged.')).toBeInTheDocument();

    expect(within(panel).queryByRole('combobox', { name: 'Assignee' })).not.toBeInTheDocument();
    expect(within(panel).getByText('Only admins can assign someone else or unassign.')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Assign to me' }));
    expect(await screen.findByText('Assigned to Current User.')).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Assign to me' })).not.toBeInTheDocument();

    expect(within(panel).getByRole('textbox', { name: 'Add a note' })).toBeInTheDocument();
  });

  it('only lets admins reopen a resolved incident', async () => {
    configureMock({ role: 'responder' });
    const { panel } = await openIncident('resolved');

    expect(await within(panel).findByText('Only admins can reopen a resolved incident.')).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Reopen' })).not.toBeInTheDocument();
  });

  it('changes what is offered as soon as the role is switched in the Mock API panel', async () => {
    const { user } = renderApp('/incidents');
    await screen.findByRole('checkbox', { name: 'Select all incidents on this page' });
    expect(screen.getByRole('link', { name: 'New incident' })).toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: 'Mock API controls' }));
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Your role' }), 'Viewer');

    await waitFor(() => expect(screen.queryByRole('link', { name: 'New incident' })).not.toBeInTheDocument());
    expect(screen.queryByRole('checkbox', { name: /^Select/ })).not.toBeInTheDocument();
  });

  it('rolls back and explains when the server refuses a change the role no longer allows', async () => {
    const { user, panel } = await openIncident('triggered');
    const acknowledge = await within(panel).findByRole('button', { name: 'Acknowledge' });
    // The role changes on the server after the page loaded, e.g. an admin downgraded this account.
    configureMock({ role: 'viewer' });

    await user.click(acknowledge);

    expect(await screen.findByText("Couldn't update the status")).toBeInTheDocument();
    expect(screen.getByText(/Your role doesn't allow this/)).toBeInTheDocument();
    await waitFor(() =>
      expect(within(panel).getByRole('listitem', { current: 'step' })).toHaveTextContent('Triggered'),
    );
  });
});
