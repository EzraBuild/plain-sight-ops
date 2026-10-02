import { LoaderCircle } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

const VARIANTS = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary/85 disabled:opacity-50',
  secondary: 'border border-border bg-background text-foreground hover:bg-accent disabled:text-muted-foreground',
  ghost: 'text-foreground hover:bg-accent disabled:text-muted-foreground',
  danger: 'bg-destructive text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50',
} as const;

const SIZES = {
  sm: 'h-8 gap-1.5 px-3 text-xs',
  md: 'h-9 gap-2 px-4 text-sm',
  icon: 'size-9 justify-center',
} as const;

export type ButtonVariant = keyof typeof VARIANTS;
export type ButtonSize = keyof typeof SIZES;

/** Shared with links that should look like buttons. */
export function buttonClasses({
  variant = 'secondary',
  size = 'md',
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  return cn(
    'inline-flex shrink-0 items-center rounded-md font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed',
    focusRing,
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Disables the button and shows a spinner, e.g. while a request is in flight. */
  isLoading?: boolean;
}

export function Button({
  variant,
  size,
  isLoading = false,
  className,
  disabled,
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={buttonClasses({ variant, size, className })}
      {...props}
    >
      {isLoading && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

/** Icon-only button. The label is required: it becomes the accessible name and tooltip. */
export function IconButton({ label, ...props }: Omit<ButtonProps, 'aria-label' | 'size'> & { label: string }) {
  return <Button aria-label={label} title={label} size="icon" variant="ghost" {...props} />;
}
