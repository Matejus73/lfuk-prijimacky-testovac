import { memo, useState } from 'react';
import type { KnowledgeState, Question, QuestionFlag, QuestionStats, Subject } from '../../types.ts';
import { roundStat } from '../../utils/questionUtils.ts';
import {
  getKnowledgeLabel,
  getKnowledgeState,
  getMasteryPercentage,
  getRealKnowledgeState,
} from '../../utils/scoringUtils.ts';
import { useCurrentJumpRef, usePresence } from '../../utils/useAnimationHelpers.ts';
import { EdgeLight } from '../common/EdgeLight.tsx';
import {
  AlmostIcon,
  BookmarkRibbonIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleHelpIcon,
  CloseIcon,
} from '../common/Icons.tsx';
import { RollingNumber } from '../common/RollingNumber.tsx';

interface HistoryItemProps {
  itemKey: string;
  subject: Subject;
  showSubjectBadge?: boolean;
  question: Question;
  index: number;
  questionStats?: QuestionStats;
  isCurrent: boolean;
  isExpanded: boolean;
  onSelect: (subject: Subject, index: number) => void;
  onToggleExpand: (key: string) => void;
}

const STATE_TEXT_CLASS: Record<KnowledgeState, string> = {
  knows: 'text-emerald-800',
  almost: 'text-amber-500',
  'doesnt-know': 'text-rose-800',
  unanswered: 'text-gray-500',
};

export const HistoryItem = memo(function HistoryItem({
  itemKey,
  subject,
  showSubjectBadge = false,
  question,
  index,
  questionStats,
  isCurrent,
  isExpanded,
  onSelect,
  onToggleExpand,
}: HistoryItemProps) {
  const jumpRef = useCurrentJumpRef<HTMLSpanElement>(isCurrent);
  const { shouldRender: shouldRenderDetails, isVisible: isDrawerOpen } = usePresence(
    isExpanded,
    290,
  );

  const flag = questionStats?.flag;
  const [lastFlag, setLastFlag] = useState<QuestionFlag | undefined>(flag);
  if (flag && flag !== lastFlag) {
    setLastFlag(flag);
  }
  const renderedFlag = flag ?? lastFlag;
  const isDrawerSettling = shouldRenderDetails && !isDrawerOpen;

  const knowledgeState = getKnowledgeState(questionStats);
  const realState = getRealKnowledgeState(questionStats);
  const isForced = Boolean(questionStats?.forcedState);
  const knowledgeLabel = getKnowledgeLabel(knowledgeState);
  const masteryPercentage = getMasteryPercentage(questionStats);
  const attempts = questionStats?.attempts ?? 0;
  const hasAttempts = attempts > 0;
  const correctCount = roundStat(questionStats?.correct ?? 0);
  const incorrectCount = roundStat(questionStats?.incorrect ?? 0);

  const flagLabel = flag ? `${flag.charAt(0).toUpperCase()}${flag.slice(1)}` : '';
  const stateTextClass = STATE_TEXT_CLASS[knowledgeState];
  const stateDisplayLabel = isForced ? `${knowledgeLabel} (forced)` : knowledgeLabel;
  const badgeTitle = isForced
    ? `${stateDisplayLabel} · Real: ${hasAttempts ? `${getKnowledgeLabel(realState)} ${masteryPercentage}%` : 'unanswered'}`
    : hasAttempts
      ? `${knowledgeLabel} · ${correctCount}✓ / ${incorrectCount}✕`
      : 'Never answered';
  const flagTooltip = flag ? `${flagLabel} flag` : undefined;

  const renderStateIcon = () => {
    switch (knowledgeState) {
      case 'knows':
        return <CheckIcon className="h-3.5 w-3.5 shrink-0" />;
      case 'almost':
        return <AlmostIcon className="h-3.5 w-3.5 shrink-0" />;
      case 'doesnt-know':
        return <CloseIcon className="h-3.5 w-3.5 shrink-0" />;
      case 'unanswered':
        return <CircleHelpIcon className="h-3.5 w-3.5 shrink-0" />;
    }
  };

  return (
    <div
      data-drawer-settling={isDrawerSettling ? '1' : undefined}
      className={`history-item shadow-2xs ${
        isCurrent ? 'history-item-current' : ''
      } ${isExpanded ? 'history-item-expanded' : ''}`}
    >
      <EdgeLight
        channel="copy"
        burstTiming="shutter"
        className="edge-light-history-item"
      />
      <div className="history-item-header">
        <button
          type="button"
          onClick={() => onSelect(subject, index)}
          className="flex min-w-0 flex-1 cursor-pointer items-stretch self-stretch pl-3.5 pr-1 text-left"
        >
          <div className="flex w-full items-stretch justify-between gap-2.5">
            <span className="flex min-w-0 items-baseline">
              <span
                className={`history-item-number shrink-0 py-2 ${
                  showSubjectBadge ? 'history-item-number-stacked' : ''
                }`.trim()}
              >
                <span className="inline-flex items-baseline">
                  <span ref={jumpRef} className="inline-block">
                    {index + 1}
                  </span>
                  .
                </span>
                {showSubjectBadge && (
                  <span className="history-subject-sublabel">
                    {subject === 'Biology' ? 'Bio' : 'Chem'}
                  </span>
                )}
              </span>
              <span
                className={`history-flag-slot ${renderedFlag ? `history-flag-${renderedFlag}` : ''}`.trim()}
                data-tooltip={flagTooltip}
                aria-hidden="true"
              >
                <span
                  className={`history-flag-ribbon ${flag ? 'history-flag-ribbon-visible' : ''}`.trim()}
                >
                  <BookmarkRibbonIcon
                    hollow={renderedFlag === 'gray'}
                    className="h-[13px] w-[9px]"
                  />
                </span>
              </span>
              <span className="min-w-0 py-2">
                <span
                  className={`history-item-question min-w-0 line-clamp-2 ${
                    isCurrent ? 'history-item-question-current' : ''
                  }`}
                >
                  {question.question}
                </span>
              </span>
            </span>

            {hasAttempts ? (
              <span
                className={`history-item-mastery flex shrink-0 self-center items-center gap-1 py-2 text-xs font-semibold ${stateTextClass}`}
                data-tooltip={badgeTitle}
                aria-label={`${stateDisplayLabel} ${masteryPercentage}%`}
              >
                {renderStateIcon()}
                <RollingNumber value={masteryPercentage} suffix="%" align="right" />
              </span>
            ) : (
              <span
                className={`flex shrink-0 self-center items-center py-2 ${stateTextClass}`}
                data-tooltip={badgeTitle}
                aria-label={stateDisplayLabel}
              >
                {renderStateIcon()}
              </span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onToggleExpand(itemKey)}
          data-tooltip={isExpanded ? 'Hide options' : 'Show options'}
          aria-label={`${isExpanded ? 'Collapse' : 'Expand'} question ${index + 1} answer`}
          aria-expanded={isExpanded}
          className="history-expand-btn mr-2 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md"
        >
          <span
            className={`history-chevron ${
              isExpanded ? 'history-chevron-expanded' : ''
            }`}
          >
            <ChevronDownIcon />
          </span>
        </button>
      </div>

      {shouldRenderDetails && (
        <div
          className={`history-details-drawer ${
            isDrawerOpen ? 'history-details-drawer-open' : ''
          }`}
          inert={!isExpanded}
          aria-hidden={!isExpanded}
        >
          <div className="history-details-drawer-inner">
            <div className="history-details px-3.5 pb-3.5 pt-3">
              {(hasAttempts || isForced) && (
                <div className="mb-2.5 flex items-center text-xs text-gray-500">
                  {hasAttempts ? (
                    <span className="tabular-nums">
                      {attempts} {attempts === 1 ? 'attempt' : 'attempts'} ({correctCount}✓ /{' '}
                      {incorrectCount}✕)
                    </span>
                  ) : (
                    <span>Real: never answered</span>
                  )}
                </div>
              )}
              <div className="space-y-2">
                {question.options.map((option) => {
                  const wasSelected = questionStats?.lastAnswer?.includes(option.label) ?? false;
                  let optionStyle = 'border-gray-200 bg-white';

                  if (wasSelected) {
                    optionStyle = option.is_correct
                      ? 'border-emerald-500 bg-emerald-50'
                      : 'border-rose-500 bg-rose-50';
                  } else if (option.is_correct && hasAttempts) {
                    optionStyle = 'border-emerald-500 bg-emerald-50/50';
                  }

                  return (
                    <label
                      key={option.label}
                      className={`history-expanded-option flex items-start px-2.5 py-2 text-sm ${optionStyle}`}
                    >
                      <input
                        type="checkbox"
                        name={`history-${itemKey}-option-${option.label}`}
                        checked={wasSelected}
                        disabled
                        readOnly
                        className="circle-checkbox mt-[0.1875rem]"
                      />
                      <span className="ml-2.5 leading-snug text-gray-800">
                        <strong className="mr-1 font-semibold">{option.label})</strong>
                        {option.text}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
