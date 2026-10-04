/**
 * Purely decorative card details: brackets on the four corners, a diagonal
 * hatch that fades out from the top corner, and a field of small squares
 * along the bottom that keep lighting up and fading out. All of it is hidden
 * from assistive tech and from the pointer, so it never gets in the way.
 */
import type { CSSProperties } from 'react';
import { cn } from '@/lib/cn';

const BRACKETS = [
  '-top-px -left-px border-t-2 border-l-2',
  '-top-px -right-px border-t-2 border-r-2',
  '-bottom-px -left-px border-b-2 border-l-2',
  '-right-px -bottom-px border-r-2 border-b-2',
];

/** L-shaped marks drawn over the corners of a `relative` box's border, a little heavier than it. */
export function CornerMarks({ className }: { className?: string }) {
  return (
    <>
      {BRACKETS.map((position) => (
        <span
          key={position}
          aria-hidden
          className={cn('pointer-events-none absolute size-2.5 border-corner', position, className)}
        />
      ))}
    </>
  );
}

/** Diagonal //// lines in the top-right corner, fading out toward the content. */
export function Hatch({ className }: { className?: string }) {
  // Two layers because each has its own mask: the outer one fades, the inner one draws the lines.
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom_left,black,transparent_55%)]',
        className,
      )}
    >
      <span className="bg-hatch absolute inset-0" />
    </span>
  );
}

/** Must match the 10px tile and the 2px square at (4, 4) in the bg-dots utility. */
const DOT_PITCH = 10;
const DOT_OFFSET = 4;
const ROWS = 6;
const COLUMNS = 40;
const LIT_DOTS = 36;

/** Small deterministic random sequence, so a card's dots don't jump around between renders. */
function sequence(seed: number) {
  let state = seed * 2654435761 + 1;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

function litDots(seed: number) {
  const random = sequence(seed);
  return Array.from({ length: LIT_DOTS }, () => {
    const duration = 1.4 + random() * 2;
    return {
      top: Math.floor(random() * ROWS) * DOT_PITCH + DOT_OFFSET,
      left: Math.floor(random() * COLUMNS) * DOT_PITCH + DOT_OFFSET,
      // A negative delay starts each dot partway through its cycle, so they don't all begin dark.
      style: { animationDuration: `${duration}s`, animationDelay: `${-random() * duration}s` },
    };
  });
}

/**
 * A grid of dim squares along the bottom of a card, fading out upward, where
 * dots keep lighting up and fading out at random. Only opacity animates, and
 * nothing moves for people who ask for reduced motion.
 */
export function DotField({ seed, className }: { seed: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-x-0 bottom-0 h-16 overflow-hidden [mask-image:linear-gradient(to_top,black,transparent)]',
        className,
      )}
    >
      <span className="bg-dots absolute inset-0" />
      {litDots(seed).map(({ top, left, style }, index) => (
        <span
          key={index}
          className="absolute size-0.5 bg-dot-lit opacity-0 motion-safe:animate-twinkle"
          style={{ top, left, ...style } satisfies CSSProperties}
        />
      ))}
    </span>
  );
}
