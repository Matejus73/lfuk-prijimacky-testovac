type PersistTask = () => void;

interface PendingEntry {
  timerId: number | null;
  idleId: number | null;
  task: PersistTask;
}

const pendingTasks = new Map<string, PendingEntry>();
let listenersAttached = false;

const cancelIdle = (id: number): void => {
  if (typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
    window.cancelIdleCallback(id);
  }
};

const runEntry = (key: string): void => {
  const entry = pendingTasks.get(key);
  if (!entry) return;
  pendingTasks.delete(key);
  if (entry.timerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(entry.timerId);
  }
  if (entry.idleId !== null) {
    cancelIdle(entry.idleId);
  }
  entry.task();
};

/**
 * Immediately executes all queued persistence writes (used on page hide/unload
 * so no state changes are ever lost).
 */
export const flushPendingPersistence = (): void => {
  if (pendingTasks.size === 0) return;
  const keys = Array.from(pendingTasks.keys());
  for (const key of keys) {
    try {
      runEntry(key);
    } catch {
      // Continue flushing remaining persistence tasks even if one throws.
    }
  }
};

const ensureUnloadListeners = (): void => {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;

  window.addEventListener('pagehide', flushPendingPersistence);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushPendingPersistence();
      }
    });
  }
};

/**
 * Schedules a localStorage persistence write off the active animation frames
 * so JSON serialization never blocks CSS transitions. Rapid updates to the same
 * key are coalesced, and pending writes are always flushed on pagehide.
 */
export const schedulePersist = (key: string, task: PersistTask, delayMs = 180): void => {
  if (typeof window === 'undefined') {
    task();
    return;
  }

  ensureUnloadListeners();

  const existing = pendingTasks.get(key);
  if (existing) {
    if (existing.timerId !== null) {
      window.clearTimeout(existing.timerId);
    }
    if (existing.idleId !== null) {
      cancelIdle(existing.idleId);
    }
  }

  const entry: PendingEntry = {
    timerId: null,
    idleId: null,
    task,
  };

  entry.timerId = window.setTimeout(() => {
    entry.timerId = null;
    if (typeof window.requestIdleCallback === 'function') {
      entry.idleId = window.requestIdleCallback(
        () => {
          runEntry(key);
        },
        { timeout: 350 },
      );
    } else {
      runEntry(key);
    }
  }, delayMs);

  pendingTasks.set(key, entry);
};
