import { CircleAlert, MapPinOff, RefreshCw } from 'lucide-react';
import { Link, isRouteErrorResponse, useRouteError } from 'react-router';
import { Button, buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';

/** A lazy-loaded chunk failed to download, typically after a new deploy. */
function isChunkLoadError(error: unknown): boolean {
  return (
    error instanceof Error &&
    /dynamically imported module|module script failed|loading chunk|importing a module script/i.test(error.message)
  );
}

function ErrorActions() {
  return (
    <div className="flex flex-wrap justify-center gap-3">
      <Button variant="primary" onClick={() => window.location.reload()}>
        <RefreshCw className="size-4" aria-hidden />
        Reload page
      </Button>
      <Link to="/incidents" reloadDocument className={buttonClasses()}>
        Go to incidents
      </Link>
    </div>
  );
}

/**
 * Route-level error boundary. Shows plain language only: no stack traces,
 * error names or messages from the code.
 */
export function RouteError() {
  const error = useRouteError();

  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;

  return (
    <>
      <title>Something went wrong | Plain Sight Ops</title>
      <EmptyState
        role="alert"
        tone="error"
        icon={CircleAlert}
        title={isChunkLoadError(error) ? "This page didn't load" : 'Something went wrong'}
        action={<ErrorActions />}
      >
        {isChunkLoadError(error)
          ? "Part of the app couldn't be downloaded, usually because a new version was just released. Reload the page to continue."
          : 'An unexpected problem stopped this page from showing. Your data is safe. Reload the page, or go back to the incident list.'}
      </EmptyState>
    </>
  );
}

export function NotFoundPage() {
  return (
    <>
      <title>Page not found | Plain Sight Ops</title>
      <EmptyState
        icon={MapPinOff}
        title="Page not found"
        action={
          <Link to="/incidents" className={buttonClasses({ variant: 'primary' })}>
            Go to incidents
          </Link>
        }
      >
        The page you&apos;re looking for doesn&apos;t exist or has moved.
      </EmptyState>
    </>
  );
}
