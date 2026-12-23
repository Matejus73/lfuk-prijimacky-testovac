import { memo, type CSSProperties } from 'react';
import { useMotionClass } from '../../utils/useAnimationHelpers.ts';
import { EdgeLight } from '../common/EdgeLight.tsx';
import { AlmostIcon, CheckIcon, CloseIcon, ReviseIcon } from '../common/Icons.tsx';
import { RollingNumber } from '../common/RollingNumber.tsx';

interface AccuracyProgressBarProps {
  knowsCount: number;
  almostCount: number;
  doesntKnowCount: number;
  answeredCount: number;
  revisedInGoCount?: number;
  toReviseNowCount?: number;
  variant?: 'practice' | 'revision' | 'test-review';
}

export const AccuracyProgressBar = memo(function AccuracyProgressBar({
  knowsCount,
  almostCount,
  doesntKnowCount,
  answeredCount,
  revisedInGoCount = 0,
  toReviseNowCount = 0,
  variant = 'practice',
}: AccuracyProgressBarProps) {
  const variantMotionClass = useMotionClass(variant === 'revision' ? 'rev' : 'std', 'fade');

  if (variant === 'revision') {
    const revisedCount = revisedInGoCount;
    const toReviseCount = toReviseNowCount;
    const hasRevised = revisedCount > 0;
    const hasToRevise = toReviseCount > 0;
    const hasCategorized = hasRevised || hasToRevise;

    return (
      <div
        className={`accuracy-bar-wrap ${variantMotionClass}`.trim()}
        data-tooltip={`${revisedCount} revised now · ${toReviseCount} left (resets in Practice/Test)`}
      >
        <span
          className={`accuracy-bar-count text-emerald-800 ${
            hasRevised ? 'opacity-100' : 'opacity-70'
          }`}
          aria-label={`${revisedCount} revised in this go`}
          data-tooltip="Revised in this run"
        >
          <CheckIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
          <RollingNumber value={revisedCount} align="left" />
        </span>

        <div
          className={`accuracy-bar-track ${hasRevised ? 'accuracy-bar-track-active' : ''}`}
          style={
            {
              '--segment-grow': hasRevised ? revisedCount : 0,
            } as CSSProperties
          }
          aria-hidden="true"
        >
          <div className="accuracy-bar-segment accuracy-bar-segment-knows w-full" />
          {hasRevised && <EdgeLight channel="copy" burstTiming="shutter" rimWidth={1.15} />}
        </div>

        <span
          className={`accuracy-bar-count accuracy-bar-count-spaced stats-item-forgetting ${
            hasToRevise ? 'opacity-100' : 'opacity-70'
          }`}
          aria-label={`${toReviseCount} to revise now`}
          data-tooltip="Left to revise now"
        >
          <ReviseIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
          <RollingNumber value={toReviseCount} align="left" />
        </span>

        <div
          className={`accuracy-bar-track ${hasToRevise ? 'accuracy-bar-track-active' : ''}`}
          style={
            {
              '--segment-grow': hasToRevise ? toReviseCount : 0,
            } as CSSProperties
          }
          aria-hidden="true"
        >
          <div className="accuracy-bar-segment accuracy-bar-segment-doesnt-know w-full" />
          {hasToRevise && <EdgeLight channel="copy" burstTiming="shutter" rimWidth={1.15} />}
        </div>

        <div
          className={`accuracy-bar-track ${
            !hasCategorized ? 'accuracy-bar-track-active accuracy-bar-track-empty' : ''
          }`}
          style={
            {
              '--segment-grow': !hasCategorized ? 1 : 0,
            } as CSSProperties
          }
          aria-hidden="true"
        >
          {!hasCategorized && <EdgeLight channel="copy" burstTiming="shutter" rimWidth={1.15} />}
        </div>
      </div>
    );
  }

  const hasAnswered = answeredCount > 0;
  const hasKnows = knowsCount > 0;
  const hasAlmost = almostCount > 0;
  const hasDoesntKnow = doesntKnowCount > 0;
  const isTestReview = variant === 'test-review';
  const knowsTooltip = isTestReview
    ? `Perfect (+4 pts): ${knowsCount}`
    : `Knows: ${knowsCount}`;
  const almostTooltip = isTestReview
    ? `Partial (0 to +2): ${almostCount}`
    : `Almost knows: ${almostCount}`;
  const doesntKnowTooltip = isTestReview
    ? `Negative (−2 to −4): ${doesntKnowCount}`
    : `Doesn't know: ${doesntKnowCount}`;
  const wrapTooltip = isTestReview
    ? `${knowsCount} perfect (+4) · ${almostCount} partial · ${doesntKnowCount} negative`
    : `${knowsCount} knows · ${almostCount} almost · ${doesntKnowCount} doesn't know`;

  return (
    <div
      className={`accuracy-bar-wrap ${variantMotionClass}`.trim()}
      data-tooltip={wrapTooltip}
    >
      <span
        className={`accuracy-bar-count text-emerald-800 ${
          hasKnows ? 'opacity-100' : 'opacity-70'
        }`}
        aria-label={isTestReview ? `${knowsCount} perfect` : `${knowsCount} knows`}
        data-tooltip={knowsTooltip}
      >
        <CheckIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
        <RollingNumber value={knowsCount} align="left" />
      </span>

      <div
        className={`accuracy-bar-track ${hasKnows ? 'accuracy-bar-track-active' : ''}`}
        style={
          {
            '--segment-grow': hasKnows ? knowsCount : 0,
          } as CSSProperties
        }
        aria-hidden="true"
      >
        <div className="accuracy-bar-segment accuracy-bar-segment-knows w-full" />
        {hasKnows && <EdgeLight channel="copy" burstTiming="shutter" rimWidth={1.15} />}
      </div>

      <span
        className={`accuracy-bar-count accuracy-bar-count-spaced text-amber-500 ${
          hasAlmost ? 'opacity-100' : 'opacity-70'
        }`}
        aria-label={isTestReview ? `${almostCount} partial` : `${almostCount} almost knows`}
        data-tooltip={almostTooltip}
      >
        <AlmostIcon className="h-3.5 w-3.5 shrink-0" />
        <RollingNumber value={almostCount} align="left" />
      </span>

      <div
        className={`accuracy-bar-track ${hasAlmost ? 'accuracy-bar-track-active' : ''}`}
        style={
          {
            '--segment-grow': hasAlmost ? almostCount : 0,
          } as CSSProperties
        }
        aria-hidden="true"
      >
        <div className="accuracy-bar-segment accuracy-bar-segment-almost w-full" />
        {hasAlmost && <EdgeLight channel="copy" burstTiming="shutter" rimWidth={1.15} />}
      </div>

      <span
        className={`accuracy-bar-count accuracy-bar-count-spaced text-rose-800 ${
          hasDoesntKnow ? 'opacity-100' : 'opacity-70'
        }`}
        aria-label={isTestReview ? `${doesntKnowCount} negative` : `${doesntKnowCount} doesn't know`}
        data-tooltip={doesntKnowTooltip}
      >
        <CloseIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
        <RollingNumber value={doesntKnowCount} align="left" />
      </span>

      <div
        className={`accuracy-bar-track ${hasDoesntKnow ? 'accuracy-bar-track-active' : ''}`}
        style={
          {
            '--segment-grow': hasDoesntKnow ? doesntKnowCount : 0,
          } as CSSProperties
        }
        aria-hidden="true"
      >
        <div className="accuracy-bar-segment accuracy-bar-segment-doesnt-know w-full" />
        {hasDoesntKnow && <EdgeLight channel="copy" burstTiming="shutter" rimWidth={1.15} />}
      </div>

      <div
        className={`accuracy-bar-track ${
          !hasAnswered ? 'accuracy-bar-track-active accuracy-bar-track-empty' : ''
        }`}
        style={
          {
            '--segment-grow': !hasAnswered ? 1 : 0,
          } as CSSProperties
        }
        aria-hidden="true"
      >
        {!hasAnswered && <EdgeLight channel="copy" burstTiming="shutter" rimWidth={1.15} />}
      </div>
    </div>
  );
});
