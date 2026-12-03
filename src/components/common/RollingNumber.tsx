import { memo, useState } from 'react';

interface RollingNumberProps {
  value: number;
  prefix?: string;
  suffix?: string;
  align?: 'left' | 'center' | 'right';
  className?: string;
  formatValue?: (value: number) => string;
}

interface RollState {
  current: number;
  previous: number | null;
  direction: 'up' | 'down';
  tick: number;
}

export const RollingNumber = memo(function RollingNumber({
  value,
  prefix = '',
  suffix = '',
  align = 'left',
  className = '',
  formatValue,
}: RollingNumberProps) {
  const [rollState, setRollState] = useState<RollState>({
    current: value,
    previous: null,
    direction: 'up',
    tick: 0,
  });

  if (value !== rollState.current) {
    setRollState({
      current: value,
      previous: rollState.current,
      direction: value > rollState.current ? 'up' : 'down',
      tick: rollState.tick + 1,
    });
  }

  const alignClass =
    align === 'right'
      ? 'rolling-number-outgoing-right'
      : align === 'center'
        ? 'rolling-number-outgoing-center'
        : 'rolling-number-outgoing-left';

  const isAnimating = rollState.previous !== null && rollState.tick > 0;

  const enterClass = isAnimating
    ? rollState.direction === 'up'
      ? 'rolling-number-enter-up'
      : 'rolling-number-enter-down'
    : '';

  const exitClass = isAnimating
    ? rollState.direction === 'up'
      ? 'rolling-number-exit-up'
      : 'rolling-number-exit-down'
    : '';

  const formattedPrevious =
    rollState.previous !== null
      ? formatValue
        ? formatValue(rollState.previous)
        : rollState.previous
      : null;
  const formattedCurrent = formatValue ? formatValue(rollState.current) : rollState.current;

  return (
    <span className={`rolling-number ${className}`.trim()}>
      {prefix && <span>{prefix}</span>}
      <span className="rolling-number-stage">
        {isAnimating && (
          <span
            key={`out-${rollState.tick}`}
            className={`rolling-number-outgoing ${alignClass} ${exitClass}`}
            aria-hidden="true"
          >
            {formattedPrevious}
          </span>
        )}
        <span
          key={`in-${rollState.tick}`}
          className={`rolling-number-incoming ${enterClass}`.trim()}
        >
          {formattedCurrent}
        </span>
      </span>
      {suffix && <span>{suffix}</span>}
    </span>
  );
});
