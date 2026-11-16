import type { ComponentProps } from 'react';

/** The Plain Sight Ops mark: a peak with a point on it. Takes the current text color. */
export function LogoMark(props: ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M10.4 3h3.2l7.9 18h-3.6L12 6.6 6.1 21H2.5L10.4 3Z" />
      <circle cx="12" cy="15.4" r="2.2" />
    </svg>
  );
}
