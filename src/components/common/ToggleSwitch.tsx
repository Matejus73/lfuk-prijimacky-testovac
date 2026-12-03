import { memo } from 'react';
import { EdgeLight } from './EdgeLight.tsx';
import { ModifiedIcon } from './Icons.tsx';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: () => void;
  label: string;
  activeBadgeText: string;
  inactiveBadgeText: string;
  title?: string;
  ariaLabel?: string;
  disabled?: boolean;
  activeColor?: 'highlight' | 'revision' | 'random';
  size?: 'default' | 'wide';
  isModified?: boolean;
  className?: string;
}

export const ToggleSwitch = memo(function ToggleSwitch({
  checked,
  onChange,
  label,
  activeBadgeText,
  inactiveBadgeText,
  title,
  ariaLabel,
  disabled = false,
  activeColor = 'highlight',
  size = 'default',
  isModified = false,
  className = '',
}: ToggleSwitchProps) {
  const activeClass =
    activeColor === 'revision'
      ? 'toggle-switch-btn-active-revision'
      : activeColor === 'random'
        ? 'toggle-switch-btn-active-random'
        : 'toggle-switch-btn-active';

  return (
    <div className={`flex shrink-0 items-center gap-1.5 ${className}`.trim()}>
      <span
        className={`inline-flex items-center gap-1 text-xs font-semibold ${
          isModified ? 'toggle-switch-label-modified' : 'text-gray-500'
        } ${disabled ? 'opacity-40' : ''}`}
      >
        {isModified && (
          <span className="edit-element-icon" aria-hidden="true">
            <ModifiedIcon className="h-3 w-3" />
          </span>
        )}
        <span>{label}:</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onChange}
        disabled={disabled}
        data-tooltip={title}
        aria-label={(ariaLabel ?? title ?? label).replace(/\s*\n\s*/g, ' — ')}
        className={`toggle-switch-btn ${
          size === 'wide' ? 'toggle-switch-btn-wide' : ''
        } ${
          checked ? activeClass : 'toggle-switch-btn-inactive'
        } ${isModified ? 'toggle-switch-btn-modified' : ''}`.trim()}
      >
        <EdgeLight channel="copy" burstTiming="shutter" />
        <span
          className={`toggle-switch-track ${
            checked ? 'toggle-switch-track-checked' : 'toggle-switch-track-unchecked'
          }`}
        >
          <span className="toggle-switch-item" aria-hidden={checked}>
            {inactiveBadgeText}
          </span>
          <span className="toggle-switch-item" aria-hidden={!checked}>
            {activeBadgeText}
          </span>
        </span>
      </button>
    </div>
  );
});
