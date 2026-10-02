import { getErrorMessage } from '@/api/errors';
import { DEFAULT_LIST_QUERY } from '@/api/list-query';
import { useIncidents } from '@/features/incidents/api/queries';
import { useIncidentEvents } from '@/features/incidents/api/realtime';

/** Temporary screen that confirms the data layer works end to end in the browser. */
export function App() {
  const incidents = useIncidents(DEFAULT_LIST_QUERY);
  const liveStatus = useIncidentEvents();

  let message = 'Loading incidents...';
  if (incidents.isError) message = getErrorMessage(incidents.error);
  else if (incidents.data) message = `${incidents.data.total} incidents loaded.`;

  return (
    <main className="p-8">
      <h1 className="text-xl font-semibold">AtlasOps</h1>
      <p role="status" className="mt-2 text-slate-700">
        {message}
      </p>
      <p className="mt-1 text-sm text-slate-500">Real-time updates: {liveStatus}</p>
    </main>
  );
}
