export interface ClientPoint {
  x: number;
  y: number;
}

export interface PointerTrackerListener {
  onUpdate: (point: ClientPoint) => void;
  onLeave?: () => void;
}

const listeners = new Set<PointerTrackerListener>();
let lastClientPoint: ClientPoint | null = null;
let lastTouchTimestamp = 0;
let lastPointerEventTimestamp = 0;
let listenersAttached = false;

function notifyUpdate(point: ClientPoint): void {
  for (const listener of listeners) {
    listener.onUpdate(point);
  }
}

function notifyLeave(): void {
  for (const listener of listeners) {
    listener.onLeave?.();
  }
}

function setPoint(x: number, y: number): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  lastClientPoint = { x, y };
  notifyUpdate(lastClientPoint);
}

function handlePointerEvent(event: PointerEvent): void {
  const now = Date.now();
  if (event.pointerType === 'touch') {
    lastTouchTimestamp = now;
    if (lastClientPoint !== null) {
      lastClientPoint = null;
      notifyLeave();
    }
    return;
  }
  lastPointerEventTimestamp = now;
  setPoint(event.clientX, event.clientY);
}

function handleMouseMove(event: MouseEvent): void {
  const now = Date.now();
  if (now - lastTouchTimestamp < 500 || now - lastPointerEventTimestamp < 50) return;
  setPoint(event.clientX, event.clientY);
}

function handleWheel(event: WheelEvent): void {
  setPoint(event.clientX, event.clientY);
}

function handleScroll(): void {
  if (!lastClientPoint) return;
  notifyUpdate(lastClientPoint);
}

function handlePointerLeave(): void {
  if (lastClientPoint === null) return;
  lastClientPoint = null;
  notifyLeave();
}

function attachGlobalListeners(): void {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;

  window.addEventListener('pointermove', handlePointerEvent, { capture: true, passive: true });
  window.addEventListener('pointerdown', handlePointerEvent, { capture: true, passive: true });
  window.addEventListener('mousemove', handleMouseMove, { capture: true, passive: true });
  window.addEventListener('wheel', handleWheel, { capture: true, passive: true });
  window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
  window.addEventListener('blur', handlePointerLeave);
  if (typeof document !== 'undefined') {
    document.addEventListener('mouseleave', handlePointerLeave);
  }
}

function detachGlobalListeners(): void {
  if (!listenersAttached || typeof window === 'undefined') return;
  listenersAttached = false;

  window.removeEventListener('pointermove', handlePointerEvent, true);
  window.removeEventListener('pointerdown', handlePointerEvent, true);
  window.removeEventListener('mousemove', handleMouseMove, true);
  window.removeEventListener('wheel', handleWheel, true);
  window.removeEventListener('scroll', handleScroll, true);
  window.removeEventListener('blur', handlePointerLeave);
  if (typeof document !== 'undefined') {
    document.removeEventListener('mouseleave', handlePointerLeave);
  }
}

export function getLastClientPoint(): ClientPoint | null {
  return lastClientPoint ? { ...lastClientPoint } : null;
}

export function subscribePointerTracker(listener: PointerTrackerListener): () => void {
  listeners.add(listener);
  attachGlobalListeners();

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      detachGlobalListeners();
    }
  };
}

export function resetPointerTrackerForTests(): void {
  listeners.clear();
  detachGlobalListeners();
  lastClientPoint = null;
  lastTouchTimestamp = 0;
  lastPointerEventTimestamp = 0;
}
