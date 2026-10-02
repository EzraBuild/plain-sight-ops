/**
 * Small seedable PRNG (mulberry32). Gives deterministic seed data without
 * shipping a multi-megabyte faker bundle to the browser.
 */
export function createRandom(seed: number) {
  let state = seed >>> 0;

  function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Inclusive on both ends. */
  function int(min: number, max: number): number {
    return min + Math.floor(next() * (max - min + 1));
  }

  function pick<T>(items: readonly T[]): T {
    const item = items[Math.floor(next() * items.length)];
    if (item === undefined) throw new Error('pick() called with an empty list');
    return item;
  }

  function weighted<T>(entries: readonly (readonly [T, number])[]): T {
    const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
    let roll = next() * total;
    for (const [value, weight] of entries) {
      roll -= weight;
      if (roll < 0) return value;
    }
    const last = entries.at(-1);
    if (!last) throw new Error('weighted() called with an empty list');
    return last[0];
  }

  function chance(probability: number): boolean {
    return next() < probability;
  }

  return { next, int, pick, weighted, chance };
}

export type Random = ReturnType<typeof createRandom>;

/** Non-deterministic instance for runtime behavior (latency, chaos, simulator). */
export const runtimeRandom = createRandom(Date.now());
