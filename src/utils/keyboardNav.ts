const INTERACTIVE_ARROW_CONTAINER_SELECTOR =
  '[role="listbox"], [role="menu"], [role="dialog"], [role="radiogroup"], [role="tablist"], dialog';

/**
 * Returns true when ArrowLeft/ArrowRight should be left to native control
 * behavior (text inputs, sliders, textareas, contentEditable, dropdown menus, dialogs).
 */
export function shouldIgnoreGlobalArrowNav(target: EventTarget | null): boolean {
  if (typeof document !== 'undefined' && document.querySelector?.('dialog[open]')) {
    return true;
  }
  if (!target || typeof target !== 'object') return false;
  const el = target as HTMLElement;
  const tagName = el.tagName;
  if (tagName === 'TEXTAREA' || tagName === 'SELECT' || el.isContentEditable) {
    return true;
  }
  if (tagName === 'INPUT') {
    const inputType = (el as HTMLInputElement).type;
    if (inputType !== 'checkbox' && inputType !== 'radio') {
      return true;
    }
  }
  if (typeof el.closest === 'function' && el.closest(INTERACTIVE_ARROW_CONTAINER_SELECTOR)) {
    return true;
  }
  return false;
}

/**
 * Blurs a non-text focused control (button, checkbox, radio, link, tab) when
 * global arrow navigation fires so browsers do not suddenly activate a stray
 * blue :focus-visible ring on the previously clicked item.
 */
export function blurControlOnArrowNav(target: EventTarget | null): void {
  if (!target || typeof target !== 'object') return;
  const el = target as HTMLElement;
  if (typeof el.blur !== 'function') return;
  if (shouldIgnoreGlobalArrowNav(target)) return;
  const tagName = el.tagName;
  if (tagName === 'BUTTON' || tagName === 'A' || tagName === 'INPUT') {
    el.blur();
  }
}
