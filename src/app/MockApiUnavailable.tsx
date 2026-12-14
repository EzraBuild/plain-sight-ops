import { buttonClasses } from '@/components/ui/button';

/** Shown when the in-browser mock API (service worker) cannot start. */
export function MockApiUnavailable() {
  return (
    <main className="mx-auto max-w-lg p-8">
      <h1 className="text-xl font-medium tracking-tight text-foreground">Plain Sight Ops can't reach its data</h1>
      <p className="mt-3 text-muted-foreground">
        This demo runs its API inside your browser using a service worker, and the browser didn't allow it to start.
        Private browsing windows and some privacy settings block service workers.
      </p>
      <p className="mt-3 text-muted-foreground">Try a regular window, or reload the page.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className={buttonClasses({ variant: 'primary', className: 'mt-6' })}
      >
        Reload
      </button>
    </main>
  );
}
