import { Spinner } from '@/components/ui/feedback';

/** Shown while the code for the first page loads, e.g. a direct link to a lazy route. */
export function AppLoading() {
  return (
    <div role="status" className="flex min-h-dvh items-center justify-center gap-2 text-sm text-muted-foreground">
      <Spinner />
      Loading Plain Sight Ops
    </div>
  );
}
