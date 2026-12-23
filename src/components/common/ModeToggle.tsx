import { type KeyboardEvent, memo, useRef } from 'react';
import type { AppMode } from '../../types.ts';

const MODES: readonly AppMode[] = ['practice', 'revision', 'test'];

interface ModeToggleProps {
  mode: AppMode;
  onChange: (mode: AppMode) => void;
  hasActiveTest?: boolean;
}

export const ModeToggle = memo(function ModeToggle({
  mode,
  onChange,
  hasActiveTest = false,
}: ModeToggleProps) {
  const tabRefs = useRef<Partial<Record<AppMode, HTMLButtonElement | null>>>({});

  const thumbModifierClass =
    mode === 'revision'
      ? 'mode-toggle-thumb-revision'
      : mode === 'test'
        ? 'mode-toggle-thumb-test'
        : '';

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentMode: AppMode) => {
    const currentIndex = MODES.indexOf(currentMode);
    let nextIndex = -1;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % MODES.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + MODES.length) % MODES.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = MODES.length - 1;
    }
    if (nextIndex === -1) return;
    event.preventDefault();
    const nextMode = MODES[nextIndex];
    onChange(nextMode);
    tabRefs.current[nextMode]?.focus();
  };

  return (
    <div className="mode-toggle-bar">
      <div className="mode-toggle" role="tablist" aria-label="Mode">
        <span
          className={`mode-toggle-thumb ${thumbModifierClass}`.trim()}
          aria-hidden="true"
        />
        <button
          ref={(el) => {
            tabRefs.current.practice = el;
          }}
          type="button"
          role="tab"
          aria-selected={mode === 'practice'}
          tabIndex={mode === 'practice' ? 0 : -1}
          onClick={() => onChange('practice')}
          onKeyDown={(event) => handleTabKeyDown(event, 'practice')}
          className={`mode-toggle-btn cursor-pointer ${
            mode === 'practice' ? 'mode-toggle-btn-active' : ''
          }`}
        >
          Practice
        </button>
        <button
          ref={(el) => {
            tabRefs.current.revision = el;
          }}
          type="button"
          role="tab"
          aria-selected={mode === 'revision'}
          tabIndex={mode === 'revision' ? 0 : -1}
          onClick={() => onChange('revision')}
          onKeyDown={(event) => handleTabKeyDown(event, 'revision')}
          className={`mode-toggle-btn cursor-pointer ${
            mode === 'revision' ? 'mode-toggle-btn-active' : ''
          }`}
        >
          Revision
        </button>
        <button
          ref={(el) => {
            tabRefs.current.test = el;
          }}
          type="button"
          role="tab"
          aria-selected={mode === 'test'}
          tabIndex={mode === 'test' ? 0 : -1}
          data-tooltip={
            hasActiveTest && mode !== 'test' ? 'Test in progress' : undefined
          }
          onClick={() => onChange('test')}
          onKeyDown={(event) => handleTabKeyDown(event, 'test')}
          className={`mode-toggle-btn cursor-pointer ${
            mode === 'test' ? 'mode-toggle-btn-active' : ''
          }`}
        >
          <span>Test</span>
          <span
            className={`mode-toggle-live-dot ${
              hasActiveTest && mode !== 'test' ? 'mode-toggle-live-dot-visible' : ''
            }`}
            aria-hidden="true"
          />
        </button>
      </div>
    </div>
  );
});
