/**
 * New incidents per hour over the last 7 days, one row per day and one column
 * per hour of the user's clock, darker for busier hours. Choosing a square
 * filters the list to incidents created in that hour; choosing it again clears
 * the filter.
 *
 * It follows the ARIA grid pattern: the grid is a single tab stop, the arrow
 * keys move between hours and days, Home and End jump along a row, and Enter
 * or Space chooses a square.
 */
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { IncidentStats } from '@/api/schemas';
import { focusRing } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';

const HOUR_MS = 60 * 60 * 1000;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const LABELLED_HOURS = new Set([0, 6, 12, 18]);

const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
/** "Sun 27": some locales put the day number first, which reads oddly in a narrow column. */
const dayLabel = (at: Date) => `${weekdayFormat.format(at)} ${at.getDate()}`;
const fullDayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const hourFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric' });

/** Darker for busier hours; the count is always in the square's label too. */
const LEVELS = ['bg-accent', 'bg-foreground/20', 'bg-foreground/40', 'bg-foreground/65', 'bg-foreground'];

interface Cell {
  start: number;
  count: number;
}

interface Day {
  key: string;
  label: string;
  fullLabel: string;
  cells: (Cell | undefined)[];
}

/** Places hourly buckets on the local clock: rows are local days, columns local hours. */
function toDays({ start, counts }: IncidentStats['createdPerHour']): Day[] {
  const days = new Map<string, Day>();
  counts.forEach((count, index) => {
    const at = new Date(Date.parse(start) + index * HOUR_MS);
    const key = at.toDateString();
    let day = days.get(key);
    if (!day) {
      day = { key, label: dayLabel(at), fullLabel: fullDayFormat.format(at), cells: HOURS.map(() => undefined) };
      days.set(key, day);
    }
    const hour = at.getHours();
    const existing = day.cells[hour];
    // Clocks going back repeat an hour; count both in the same square.
    day.cells[hour] = existing ? { ...existing, count: existing.count + count } : { start: at.getTime(), count };
  });
  return [...days.values()];
}

interface Position {
  row: number;
  col: number;
}

function findPosition(days: Day[], matches: (cell: Cell) => boolean): Position | undefined {
  for (const [row, day] of days.entries()) {
    const col = day.cells.findIndex((cell) => cell !== undefined && matches(cell));
    if (col !== -1) return { row, col };
  }
  return undefined;
}

function lastPosition(days: Day[]): Position {
  for (let row = days.length - 1; row >= 0; row -= 1) {
    const cells = days[row]?.cells ?? [];
    for (let col = cells.length - 1; col >= 0; col -= 1) if (cells[col]) return { row, col };
  }
  return { row: 0, col: 0 };
}

const levelOf = (count: number, busiest: number) => (count === 0 ? 0 : Math.max(1, Math.ceil((count / busiest) * 4)));

interface ActivityHeatmapProps {
  hourly: IncidentStats['createdPerHour'];
  /** The created range the list is filtered to, if any. */
  createdFrom: string;
  createdTo: string;
  onSelect: (range: { createdFrom: string; createdTo: string }) => void;
}

export function ActivityHeatmap({ hourly, createdFrom, createdTo, onSelect }: ActivityHeatmapProps) {
  const days = useMemo(() => toDays(hourly), [hourly]);
  const busiest = Math.max(1, ...hourly.counts);
  const total = hourly.counts.reduce((sum, count) => sum + count, 0);
  const gridRef = useRef<HTMLDivElement>(null);

  // The list is filtered to exactly one hour: show which square that is.
  const isOneHour = Boolean(createdFrom && createdTo) && Date.parse(createdTo) - Date.parse(createdFrom) === HOUR_MS;
  const selectedStart = isOneHour ? Date.parse(createdFrom) : undefined;

  // The square that takes the tab stop: the last one focused, the selected hour, or else the latest hour.
  const [focused, setFocused] = useState<Position | null>(null);
  const tabStop = focused ?? findPosition(days, (cell) => cell.start === selectedStart) ?? lastPosition(days);

  const focusCell = (row: number, col: number) => {
    if (!days[row]?.cells[col]) return false;
    setFocused({ row, col });
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-cell="${row}-${col}"]`)?.focus();
    return true;
  };

  /** Moves in a direction, skipping hours outside the 7 days (before the first or after now). */
  const move = (row: number, col: number, rowStep: number, colStep: number) => {
    let r = row + rowStep;
    let c = col + colStep;
    while (r >= 0 && r < days.length && c >= 0 && c < 24) {
      if (focusCell(r, c)) return;
      r += rowStep;
      c += colStep;
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, row: number, col: number) => {
    const keys: Record<string, () => void> = {
      ArrowRight: () => move(row, col, 0, 1),
      ArrowLeft: () => move(row, col, 0, -1),
      ArrowDown: () => move(row, col, 1, 0),
      ArrowUp: () => move(row, col, -1, 0),
      Home: () => move(row, -1, 0, 1),
      End: () => move(row, 24, 0, -1),
    };
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  const choose = (cell: Cell) =>
    onSelect(
      cell.start === selectedStart
        ? { createdFrom: '', createdTo: '' }
        : { createdFrom: new Date(cell.start).toISOString(), createdTo: new Date(cell.start + HOUR_MS).toISOString() },
    );

  const columns = 'grid grid-cols-[2.75rem_repeat(24,minmax(0,1fr))] gap-[3px]';

  return (
    <div>
      {/* Hour labels for sighted users; each square's label already says its hour. */}
      <div aria-hidden className={cn(columns, 'mb-1')}>
        <span />
        {HOURS.map((hour) => (
          <span key={hour} className="font-mono text-[10px] whitespace-nowrap text-muted-foreground">
            {LABELLED_HOURS.has(hour) ? hourFormat.format(new Date(2026, 0, 1, hour)) : ''}
          </span>
        ))}
      </div>
      <div
        ref={gridRef}
        role="grid"
        aria-label={`New incidents per hour over the last 7 days: ${formatNumber(total)} in all. Choose an hour to show its incidents.`}
        className="flex flex-col gap-[3px]"
      >
        {days.map((day, row) => (
          <div key={day.key} role="row" className={columns}>
            <span role="rowheader" className="self-center font-mono text-[10px] text-muted-foreground" title={day.fullLabel}>
              {day.label}
            </span>
            {day.cells.map((cell, col) => {
              if (!cell) return <span key={col} role="gridcell" className="aspect-square" />;
              const label = `${day.fullLabel}, ${hourFormat.format(cell.start)}: ${formatNumber(cell.count)} new ${cell.count === 1 ? 'incident' : 'incidents'}`;
              const isSelected = cell.start === selectedStart;
              const isTabStop = tabStop.row === row && tabStop.col === col;
              return (
                <span key={col} role="gridcell" className="aspect-square">
                  <button
                    type="button"
                    data-cell={`${row}-${col}`}
                    tabIndex={isTabStop ? 0 : -1}
                    aria-label={label}
                    aria-pressed={isSelected}
                    title={label}
                    onClick={() => choose(cell)}
                    onFocus={() => setFocused({ row, col })}
                    onKeyDown={(event) => onKeyDown(event, row, col)}
                    className={cn(
                      'block size-full rounded-[1px] transition-shadow hover:ring-1 hover:ring-foreground/50',
                      LEVELS[levelOf(cell.count, busiest)],
                      isSelected && 'ring-2 ring-foreground ring-offset-1 ring-offset-card',
                      focusRing,
                      'focus-visible:ring-offset-1',
                    )}
                  />
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex items-center justify-end gap-1 font-mono text-[10px] text-muted-foreground">
        Less
        {LEVELS.map((level) => (
          <span key={level} className={cn('size-2.5 rounded-[1px]', level)} />
        ))}
        More
      </div>
    </div>
  );
}
