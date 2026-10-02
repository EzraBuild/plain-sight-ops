/** Shown when the in-browser mock API (service worker) cannot start. */
export function MockApiUnavailable() {
  return (
    <main className="mx-auto max-w-lg p-8">
      <h1 className="text-xl font-semibold text-slate-900">AtlasOps can't reach its data</h1>
      <p className="mt-3 text-slate-700">
        This demo runs its API inside your browser using a service worker, and the browser didn't allow it to start.
        Private browsing windows and some privacy settings block service workers.
      </p>
      <p className="mt-3 text-slate-700">Try a regular window, or reload the page.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-6 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
      >
        Reload
      </button>
    </main>
  );
}
