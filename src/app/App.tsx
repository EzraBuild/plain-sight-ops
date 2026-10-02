import { useEffect, useState } from 'react';

/** Temporary screen that confirms the mock API answers in the browser. */
export function App() {
  const [status, setStatus] = useState('Contacting the mock API...');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/incidents?pageSize=1', { signal: controller.signal })
      .then((response) => response.json() as Promise<{ total?: number }>)
      .then((body) => setStatus(`Mock API ready: ${body.total ?? 0} incidents seeded.`))
      .catch(() => {
        if (!controller.signal.aborted) setStatus('Mock API request failed.');
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="p-8">
      <h1 className="text-xl font-semibold">AtlasOps</h1>
      <p role="status" className="mt-2 text-slate-700">
        {status}
      </p>
    </main>
  );
}
