import { renderHook, waitFor } from '@testing-library/react';
import { delay, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LIST_QUERY, type IncidentListQuery } from '@/api/list-query';
import { server } from '@/test/msw-server';
import { createQueryWrapper } from '@/test/query';
import { useIncidentDetail, useIncidents } from './queries';

describe('useIncidents', () => {
  it('loads a page of incidents', async () => {
    const { wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useIncidents(DEFAULT_LIST_QUERY), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.items).toHaveLength(25);
  });

  it('aborts the previous request when the query changes', async () => {
    const slowRequests: Request[] = [];
    server.use(
      http.get('/api/incidents', async ({ request }) => {
        if (new URL(request.url).searchParams.get('q') !== 'slow') return;
        slowRequests.push(request);
        await delay(500);
      }),
    );

    const { wrapper } = createQueryWrapper();
    const { result, rerender } = renderHook(({ query }: { query: IncidentListQuery }) => useIncidents(query), {
      wrapper,
      initialProps: { query: { ...DEFAULT_LIST_QUERY, q: 'slow' } },
    });
    await waitFor(() => expect(slowRequests).toHaveLength(1));

    rerender({ query: { ...DEFAULT_LIST_QUERY, q: 'payments' } });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.total).toBeGreaterThan(0);
    expect(slowRequests[0]?.signal.aborted).toBe(true);
  });

  it('keeps the previous page on screen while the next page loads', async () => {
    const { wrapper } = createQueryWrapper();
    const { result, rerender } = renderHook(({ query }: { query: IncidentListQuery }) => useIncidents(query), {
      wrapper,
      initialProps: { query: DEFAULT_LIST_QUERY },
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    rerender({ query: { ...DEFAULT_LIST_QUERY, page: 2 } });
    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.data?.page).toBe(1);

    await waitFor(() => expect(result.current.data?.page).toBe(2));
    expect(result.current.isPlaceholderData).toBe(false);
  });
});

describe('useIncidentDetail', () => {
  it('renders from list data while the detail request is in flight', async () => {
    server.use(
      http.get('/api/incidents/:incidentId', async () => {
        await delay(300);
      }),
    );
    const { wrapper } = createQueryWrapper();
    const list = renderHook(() => useIncidents(DEFAULT_LIST_QUERY), { wrapper });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));
    const [first] = list.result.current.data?.items ?? [];
    if (!first) throw new Error('Expected at least one incident');

    const { result } = renderHook(() => useIncidentDetail(first.id), { wrapper });

    expect(result.current.data?.id).toBe(first.id);
    expect(result.current.isPlaceholderData).toBe(true);
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
  });

  it('reports a missing incident as not found', async () => {
    const { wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useIncidentDetail('INC-0'), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ isNotFound: true });
  });
});
