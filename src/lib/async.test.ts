import { describe, expect, it } from 'vitest';
import { createLimiter } from './async';

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createLimiter', () => {
  it('runs at most the limit at once, in the order tasks arrive', async () => {
    const limit = createLimiter(2);
    const tasks = Array.from({ length: 5 }, deferred);
    const started: number[] = [];
    let running = 0;
    let mostAtOnce = 0;

    const all = tasks.map((task, index) =>
      limit(async () => {
        started.push(index);
        running += 1;
        mostAtOnce = Math.max(mostAtOnce, running);
        await task.promise;
        running -= 1;
        return index;
      }),
    );

    await flush();
    expect(started).toEqual([0, 1]);

    tasks[1]?.resolve();
    await flush();
    expect(started).toEqual([0, 1, 2]);

    for (const task of tasks) task.resolve();
    expect(await Promise.all(all)).toEqual([0, 1, 2, 3, 4]);
    expect(started).toEqual([0, 1, 2, 3, 4]);
    expect(mostAtOnce).toBe(2);
  });

  it('frees the slot when a task fails', async () => {
    const limit = createLimiter(1);
    const failing = limit(() => Promise.reject(new Error('nope')));
    const next = limit(() => Promise.resolve('ran'));

    await expect(failing).rejects.toThrow('nope');
    await expect(next).resolves.toBe('ran');
  });

  it("doesn't let a newcomer jump the queue when a slot frees up", async () => {
    const limit = createLimiter(1);
    const first = deferred();
    const order: string[] = [];

    const a = limit(async () => {
      await first.promise;
      order.push('a');
    });
    const b = limit(() => {
      order.push('b');
      return Promise.resolve();
    });
    first.resolve();
    // Arrives just as "a" finishes, while "b" is still waiting.
    const c = limit(() => {
      order.push('c');
      return Promise.resolve();
    });

    await Promise.all([a, b, c]);
    expect(order).toEqual(['a', 'b', 'c']);
  });
});
