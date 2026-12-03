import { memo } from 'react';
import type { FlagSummaryItem } from '../../utils/scoringUtils.ts';
import { useMotionClass } from '../../utils/useAnimationHelpers.ts';
import { EdgeLight } from '../common/EdgeLight.tsx';
import {
  AlertTriangleIcon,
  AnsweredIcon,
  BookmarkIcon,
  CircleHelpIcon,
  MasteryIcon,
  ReviseIcon,
} from '../common/Icons.tsx';
import { RollingNumber } from '../common/RollingNumber.tsx';

interface StatsDetailsProps {
  unansweredCount: number;
  totalQuestions: number;
  answeredCount: number;
  totalAttempts: number;
  averageMasteryPercentage: number;
  keepsForgettingCount: number;
  overallRevisedCount: number;
  isRevisionMode?: boolean;
  flagSummary: FlagSummaryItem[];
}

export const StatsDetails = memo(function StatsDetails({
  unansweredCount,
  totalQuestions,
  answeredCount,
  totalAttempts,
  averageMasteryPercentage,
  keepsForgettingCount,
  overallRevisedCount,
  isRevisionMode = false,
  flagSummary,
}: StatsDetailsProps) {
  const coveragePercentage =
    totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  const modeMotionClass = useMotionClass(isRevisionMode ? 'rev' : 'prac', 'fade');

  const masteryItem = (
    <div
      className={`stats-item ${
        totalAttempts > 0 ? 'text-gray-900 opacity-100' : 'text-gray-500 opacity-70'
      }`}
      data-tooltip={totalAttempts > 0 ? 'Average mastery' : 'No attempts yet'}
      aria-label={
        totalAttempts > 0
          ? `Average mastery: ${averageMasteryPercentage}%`
          : 'Average mastery: no attempts yet'
      }
    >
      <MasteryIcon className="h-3.5 w-3.5 shrink-0 text-gray-500" />
      <span className="stats-item-label">Mastery:</span>
      {totalAttempts > 0 ? (
        <RollingNumber value={averageMasteryPercentage} suffix="%" />
      ) : (
        <span>—</span>
      )}
    </div>
  );

  return (
    <div className="stats-details-content">
      {/* Deck coverage bar + unanswered count (practice mode only) */}
      {!isRevisionMode && (
        <div className="stats-coverage-row">
          <span
            className={`stats-item ${answeredCount > 0 ? 'opacity-100' : 'opacity-70'}`}
            data-tooltip={`Answered (${coveragePercentage}%)`}
            aria-label={`Answered ${answeredCount} of ${totalQuestions}`}
          >
            <AnsweredIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
            <span className="stats-item-label">Answered:</span>
            <span className="inline-flex items-baseline">
              <RollingNumber
                value={answeredCount}
                align="left"
                className={answeredCount > 0 ? 'text-gray-900' : 'text-gray-500'}
              />
              <span className="stats-item-sub">
                /<RollingNumber value={totalQuestions} align="left" />
              </span>
            </span>
          </span>

          <div className="stats-coverage-track" aria-hidden="true">
            <div
              className={`stats-coverage-fill ${answeredCount === 0 ? 'opacity-0' : ''}`}
              style={{
                width: `${coveragePercentage}%`,
                minWidth: answeredCount > 0 ? '0.5rem' : undefined,
              }}
            />
            <EdgeLight channel="copy" burstTiming="shutter" rimWidth={1.15} />
          </div>

          <span
            className={`stats-item text-gray-500 ${
              unansweredCount > 0 ? 'opacity-100' : 'opacity-70'
            }`}
            data-tooltip={`Never answered: ${unansweredCount}`}
            aria-label={`${unansweredCount} never answered`}
          >
            <CircleHelpIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="stats-item-label">Left:</span>
            <RollingNumber value={unansweredCount} align="right" />
          </span>
        </div>
      )}

      {/* Compact inline numeric metrics */}
      <div className={`stats-numbers-row ${modeMotionClass}`.trim()}>
        {masteryItem}

        {isRevisionMode && (
          <>
            <div
              className={`stats-item ${
                overallRevisedCount > 0 ? 'text-gray-900 opacity-100' : 'text-gray-500 opacity-70'
              }`}
              data-tooltip="Checks in Revision mode"
              aria-label={`Overall revised: ${overallRevisedCount}`}
            >
              <ReviseIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
              <span className="stats-item-label">Revised:</span>
              <RollingNumber value={overallRevisedCount} align="left" />
            </div>

            <div
              className={`stats-item ${
                keepsForgettingCount > 0
                  ? 'stats-item-forgetting opacity-100'
                  : 'text-gray-500 opacity-70'
              }`}
              data-tooltip="Missed repeatedly or forgotten"
              aria-label={`Keeps forgetting: ${keepsForgettingCount}`}
            >
              <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="stats-item-label">Forgetting:</span>
              <RollingNumber value={keepsForgettingCount} align="left" />
            </div>
          </>
        )}
      </div>

      {flagSummary.length > 0 && (
        <div className="stats-flags-row" aria-label="Flagged questions by colour">
          {flagSummary.map(({ color, label, count }) => (
            <div
              key={color}
              className={`stats-item stats-flag-item history-flag-${color}`}
              data-tooltip={`${label} flag: ${count}`}
              aria-label={`${label} flag: ${count}`}
            >
              <BookmarkIcon filled className="h-3.5 w-3.5 shrink-0" />
              <RollingNumber value={count} align="left" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
