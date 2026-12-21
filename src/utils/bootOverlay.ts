/**
 * Smoothly fades away the initial fixed boot overlay after React has mounted
 * and painted the real page underneath it.
 */
export function revealAppFromBootOverlay(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const overlay = document.getElementById('boot-overlay');
  if (!overlay || overlay.dataset.leaving === '1') return;
  overlay.dataset.leaving = '1';

  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const removeOverlay = () => {
    overlay.remove();
  };

  if (reducedMotion) {
    removeOverlay();
    return;
  }

  // Wait two frames so the loaded app paints cleanly behind the overlay before revealing.
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      overlay.classList.add('boot-overlay-leaving');
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        removeOverlay();
      };
      overlay.addEventListener('transitionend', finish, { once: true });
      window.setTimeout(finish, 480);
    });
  });
}
