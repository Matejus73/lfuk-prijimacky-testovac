import { memo } from 'react';
import type { AppMode } from '../../types.ts';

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
  const thumbModifierClass =
    mode === 'revision'
      ? 'mode-toggle-thumb-revision'
      : mode === 'test'
        ? 'mode-toggle-thumb-test'
        : '';

  return (
    <div className="mode-toggle-bar">
      <div className="mode-toggle" role="tablist" aria-label="Mode">
        <span
          className={`mode-toggle-thumb ${thumbModifierClass}`.trim()}
          aria-hidden="true"
        />
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'practice'}
          onClick={() => onChange('practice')}
          className={`mode-toggle-btn cursor-pointer ${
            mode === 'practice' ? 'mode-toggle-btn-active' : ''
          }`}
        >
          Practice
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'revision'}
          onClick={() => onChange('revision')}
          className={`mode-toggle-btn cursor-pointer ${
            mode === 'revision' ? 'mode-toggle-btn-active' : ''
          }`}
        >
          Revision
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'test'}
          data-tooltip={
            hasActiveTest && mode !== 'test' ? 'Test in progress' : undefined
          }
          onClick={() => onChange('test')}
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
