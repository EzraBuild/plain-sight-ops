import { Search, X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { IconButton } from '@/components/ui/button';
import { Input } from '@/components/ui/form-controls';
import { useDebouncedValue } from '@/lib/hooks';
import { useSingleKeyShortcuts } from '@/lib/hotkeys';

export const SEARCH_DEBOUNCE_MS = 300;
export const SEARCH_INPUT_ID = 'incident-search';

interface SearchFieldProps {
  /** The search term currently in the URL. */
  value: string;
  onSearch: (term: string) => void;
}

/**
 * Typing updates the input immediately and the URL 300 ms after the user
 * stops. Enter searches right away.
 */
export function SearchField({ value, onSearch }: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const shortcutsOn = useSingleKeyShortcuts();
  const [text, setText] = useState(value);
  const debounced = useDebouncedValue(text, SEARCH_DEBOUNCE_MS);

  // The URL changed without typing (back button, "Clear all"). Show the new
  // term, unless it is just our own debounced search arriving.
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    if (value !== debounced.trim()) setText(value);
  }

  const search = useEffectEvent((term: string) => {
    if (term !== value) onSearch(term);
  });
  useEffect(() => {
    search(debounced.trim());
  }, [debounced]);

  const clear = () => {
    setText('');
    onSearch('');
    inputRef.current?.focus();
  };

  return (
    <form
      role="search"
      className="relative w-full lg:max-w-sm"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(text.trim());
      }}
    >
      <label htmlFor={SEARCH_INPUT_ID} className="sr-only">
        Search incidents
      </label>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        ref={inputRef}
        id={SEARCH_INPUT_ID}
        type="search"
        aria-keyshortcuts={shortcutsOn ? '/' : undefined}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && text) {
            event.preventDefault();
            clear();
          }
        }}
        placeholder="Search by ID, title, service or assignee"
        autoComplete="off"
        className="pr-10 pl-9 [&::-webkit-search-cancel-button]:appearance-none"
      />
      {text && (
        <IconButton label="Clear search" onClick={clear} className="absolute top-0 right-0">
          <X className="size-4" aria-hidden />
        </IconButton>
      )}
    </form>
  );
}
