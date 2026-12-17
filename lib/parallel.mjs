// @ts-check
// Runs async work over a list with a cap on how many run at once.

/**
 * Calls `worker` for every item, at most `limit` at a time, and resolves when all have finished.
 * Items are started in order. A rejected worker rejects the whole call, so catch inside `worker`
 * when one failure shouldn't stop the rest.
 * @template T
 * @param {T[]} items
 * @param {number} limit
 * @param {(item: T) => Promise<unknown>} worker
 * @returns {Promise<void>}
 */
export async function eachLimit(items, limit, worker) {
  // `limit` lanes each take the next unstarted item until none are left. JS is single-threaded,
  // so reading and bumping `next` can't race.
  let next = 0;
  const lane = async () => {
    while (next < items.length) await worker(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
}
