import { History, MessageSquare } from 'lucide-react';
import { useMemo } from 'react';
import type { Incident, IncidentActivity, IncidentNote, UserSummary } from '@/api/schemas';
import { cn } from '@/lib/cn';
import { CURRENT_USER } from '@/lib/session';
import { isOptimisticNote } from '../api/mutations';
import { RelativeTime } from '../components/people';
import { STATUS_LABELS } from '../labels';

type Entry = { kind: 'note'; at: string; note: IncidentNote } | { kind: 'activity'; at: string; activity: IncidentActivity };

const nameOf = (user: UserSummary) => (user.id === CURRENT_USER.id ? 'You' : user.name);

function describeActivity(activity: IncidentActivity): string {
  const actor = nameOf(activity.actor);
  switch (activity.type) {
    case 'created':
      return `${actor} opened the incident`;
    case 'status_changed':
      return `${actor} changed the status from ${STATUS_LABELS[activity.from]} to ${STATUS_LABELS[activity.to]}`;
    case 'assignee_changed':
      if (!activity.to) return `${actor} unassigned ${activity.from ? nameOf(activity.from) : 'the incident'}`;
      if (activity.to.id === activity.actor.id) return `${actor} took ownership`;
      if (!activity.from) return `${actor} assigned ${nameOf(activity.to)}`;
      return `${actor} reassigned the incident from ${nameOf(activity.from)} to ${nameOf(activity.to)}`;
  }
}

/** Notes and system activity in one list, newest first. */
export function Timeline({ incident }: { incident: Incident }) {
  const entries = useMemo<Entry[]>(
    () =>
      [
        ...incident.notes.map((note): Entry => ({ kind: 'note', at: note.createdAt, note })),
        ...incident.activity.map((activity): Entry => ({ kind: 'activity', at: activity.createdAt, activity })),
      ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)),
    [incident.notes, incident.activity],
  );

  return (
    <ol aria-label="Timeline, newest first" className="space-y-4">
      {entries.map((entry) =>
        entry.kind === 'note' ? (
          <NoteEntry key={entry.note.id} note={entry.note} />
        ) : (
          <li key={entry.activity.id} className="flex gap-3 text-sm">
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border bg-background text-muted-foreground">
              <History className="size-3.5" aria-hidden />
            </span>
            <p className="text-muted-foreground">
              {describeActivity(entry.activity)} <RelativeTime iso={entry.at} className="text-muted-foreground" />
            </p>
          </li>
        ),
      )}
    </ol>
  );
}

function NoteEntry({ note }: { note: IncidentNote }) {
  const isSending = isOptimisticNote(note);
  return (
    <li className={cn('flex gap-3 text-sm', isSending && 'opacity-70')}>
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border bg-background text-foreground">
        <MessageSquare className="size-3.5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-muted-foreground">
          <span className="font-medium text-foreground">{nameOf(note.author)}</span> added a note{' '}
          {isSending ? <span className="text-muted-foreground">(sending)</span> : <RelativeTime iso={note.createdAt} className="text-muted-foreground" />}
        </p>
        {/* Rendered as text, never as HTML: notes are user content. */}
        <p className="mt-1.5 rounded-md border bg-muted px-3 py-2 break-words whitespace-pre-wrap text-foreground">
          {note.message}
        </p>
      </div>
    </li>
  );
}
