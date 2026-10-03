import { useCallback, useMemo, useState } from 'react';

/**
 * The incidents picked for a bulk change. A selection belongs to one page of
 * one query: changing the filters, sort or page clears it, and incidents
 * that drop off the page (a teammate resolved one, say) drop out of it.
 */
export function useSelection(visibleIds: readonly string[], resetKey: string) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());

  const [lastResetKey, setLastResetKey] = useState(resetKey);
  if (resetKey !== lastResetKey) {
    setLastResetKey(resetKey);
    setPicked(new Set());
  }

  const selected = useMemo(() => new Set(visibleIds.filter((id) => picked.has(id))), [visibleIds, picked]);

  const toggle = useCallback(
    (id: string) =>
      setPicked((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [],
  );

  const toggleAll = useCallback((checked: boolean) => setPicked(new Set(checked ? visibleIds : [])), [visibleIds]);
  const replace = useCallback((ids: readonly string[]) => setPicked(new Set(ids)), []);

  return { selected, toggle, toggleAll, replace };
}
