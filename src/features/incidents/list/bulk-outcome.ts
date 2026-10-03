import { toast } from 'sonner';
import { formatNumber } from '@/lib/format';
import { CURRENT_USER } from '@/lib/session';
import { describeBulkFailure, type BulkChange, type BulkOutcome } from '../api/bulk';
import { STATUS_LABELS } from '../labels';

/** How many failures the toast names before summarizing the rest. */
const NAMED_FAILURES = 3;

const countOf = (count: number) => `${formatNumber(count)} ${count === 1 ? 'incident' : 'incidents'}`;

const assigneeName = (change: Extract<BulkChange, { kind: 'assignee' }>) =>
  change.assignee?.id === CURRENT_USER.id ? 'you' : change.assignee?.name;

/** "Moved 3 incidents to Resolved", "Assigned 2 incidents to you", "Unassigned 1 incident". */
export function describeChange(change: BulkChange, count: number): string {
  if (change.kind === 'status') return `Moved ${countOf(count)} to ${STATUS_LABELS[change.status]}`;
  if (!change.assignee) return `Unassigned ${countOf(count)}`;
  return `Assigned ${countOf(count)} to ${assigneeName(change)}`;
}

export function describeSkipped(change: BulkChange, count: number): string {
  if (change.kind === 'status') {
    return `Skipped ${formatNumber(count)}: already ${STATUS_LABELS[change.status]}, or the workflow doesn't allow that move.`;
  }
  if (!change.assignee) return `Skipped ${formatNumber(count)} already unassigned.`;
  return `Skipped ${formatNumber(count)} already assigned to ${assigneeName(change)}.`;
}

export function describeFailures(failed: BulkOutcome['failed']): string {
  const named = failed.slice(0, NAMED_FAILURES).map(({ id, error }) => `${id}: ${describeBulkFailure(error)}.`);
  const rest = failed.length - NAMED_FAILURES;
  return [...named, ...(rest > 0 ? [`And ${formatNumber(rest)} more.`] : [])].join(' ');
}

/** One toast for the whole batch. Failures get a Retry button. */
export function reportBulkOutcome(change: BulkChange, outcome: BulkOutcome, skipped: number, retry: () => void): void {
  const { succeeded, failed } = outcome;
  if (!failed.length) {
    toast.success(describeChange(change, succeeded.length), {
      description: skipped ? describeSkipped(change, skipped) : undefined,
    });
    return;
  }

  const title = succeeded.length
    ? `${describeChange(change, succeeded.length)}. ${formatNumber(failed.length)} failed.`
    : `Couldn't update ${countOf(failed.length)}`;
  toast.error(title, {
    description: describeFailures(failed),
    duration: 10_000,
    action: { label: 'Retry', onClick: retry },
  });
}
