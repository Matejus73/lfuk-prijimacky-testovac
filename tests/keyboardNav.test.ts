import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  blurControlOnArrowNav,
  shouldIgnoreGlobalArrowNav,
} from '../src/utils/keyboardNav.ts';

function makeMockElement(opts: {
  tagName: string;
  type?: string;
  isContentEditable?: boolean;
  insideSelector?: string;
}) {
  let blurred = false;
  return {
    tagName: opts.tagName,
    type: opts.type ?? '',
    isContentEditable: opts.isContentEditable ?? false,
    closest(selector: string) {
      return opts.insideSelector && selector.includes(opts.insideSelector) ? {} : null;
    },
    blur() {
      blurred = true;
    },
    get wasBlurred() {
      return blurred;
    },
  };
}

describe('keyboardNav', () => {
  it('ignores text inputs, sliders, textareas, selects, contentEditable, and menus', () => {
    assert.equal(shouldIgnoreGlobalArrowNav(null), false);
    assert.equal(
      shouldIgnoreGlobalArrowNav(makeMockElement({ tagName: 'INPUT', type: 'text' }) as unknown as EventTarget),
      true,
    );
    assert.equal(
      shouldIgnoreGlobalArrowNav(makeMockElement({ tagName: 'INPUT', type: 'range' }) as unknown as EventTarget),
      true,
    );
    assert.equal(
      shouldIgnoreGlobalArrowNav(makeMockElement({ tagName: 'TEXTAREA' }) as unknown as EventTarget),
      true,
    );
    assert.equal(
      shouldIgnoreGlobalArrowNav(makeMockElement({ tagName: 'SELECT' }) as unknown as EventTarget),
      true,
    );
    assert.equal(
      shouldIgnoreGlobalArrowNav(makeMockElement({ tagName: 'DIV', isContentEditable: true }) as unknown as EventTarget),
      true,
    );
    assert.equal(
      shouldIgnoreGlobalArrowNav(makeMockElement({ tagName: 'BUTTON', insideSelector: 'role="listbox"' }) as unknown as EventTarget),
      true,
    );
    assert.equal(
      shouldIgnoreGlobalArrowNav(makeMockElement({ tagName: 'BUTTON', insideSelector: 'role="tablist"' }) as unknown as EventTarget),
      true,
    );
    assert.equal(
      shouldIgnoreGlobalArrowNav(makeMockElement({ tagName: 'BUTTON', insideSelector: 'dialog' }) as unknown as EventTarget),
      true,
    );
    assert.equal(
      shouldIgnoreGlobalArrowNav(makeMockElement({ tagName: 'INPUT', type: 'checkbox' }) as unknown as EventTarget),
      false,
    );
    assert.equal(
      shouldIgnoreGlobalArrowNav(makeMockElement({ tagName: 'BUTTON' }) as unknown as EventTarget),
      false,
    );

    const originalDocument = globalThis.document;
    try {
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
          querySelector: (selector: string) => (selector.includes('dialog[open]') ? {} : null),
        },
      });
      assert.equal(
        shouldIgnoreGlobalArrowNav(makeMockElement({ tagName: 'BUTTON' }) as unknown as EventTarget),
        true,
      );
    } finally {
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originalDocument,
      });
    }
  });

  it('blurs buttons and checkboxes on arrow nav so focus-visible does not flash blue', () => {
    const checkbox = makeMockElement({ tagName: 'INPUT', type: 'checkbox' });
    blurControlOnArrowNav(checkbox as unknown as EventTarget);
    assert.equal(checkbox.wasBlurred, true);

    const button = makeMockElement({ tagName: 'BUTTON' });
    blurControlOnArrowNav(button as unknown as EventTarget);
    assert.equal(button.wasBlurred, true);

    const textInput = makeMockElement({ tagName: 'INPUT', type: 'text' });
    blurControlOnArrowNav(textInput as unknown as EventTarget);
    assert.equal(textInput.wasBlurred, false);

    const menuButton = makeMockElement({ tagName: 'BUTTON', insideSelector: 'role="listbox"' });
    blurControlOnArrowNav(menuButton as unknown as EventTarget);
    assert.equal(menuButton.wasBlurred, false);
  });
});
