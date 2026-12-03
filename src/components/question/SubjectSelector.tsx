import { memo, useState } from 'react';
import type { QuestionFlag, Subject } from '../../types.ts';
import { EdgeLight } from '../common/EdgeLight.tsx';
import { BookmarkRibbonIcon } from '../common/Icons.tsx';
import { RollingNumber } from '../common/RollingNumber.tsx';

interface SubjectSelectorProps {
  currentSubject: Subject;
  onSelectSubject: (subject: Subject) => void;
  questionNumber: number | null;
  isAllSubjects?: boolean;
  questionFlag?: QuestionFlag;
  copyPulseKey: number;
}

const SUBJECTS: Subject[] = ['Biology', 'Chemistry'];

const FILLET_FILL_PATH = 'M 0 0 L 0.5 0 L 0.5 1 A 5.5 5.5 0 0 0 6 6.5 L 6 9 L 0 9 Z';
const FILLET_BORDER_PATH = 'M 0.5 0 L 0.5 1 A 5.5 5.5 0 0 0 6 6.5';
const FILLET_SPECULAR_PATH = 'M 0.5 2 A 5.5 5.5 0 0 0 6 7.5';

function TabFillet({
  side,
  subject,
  copyPulseKey,
  isSelected,
}: {
  side: 'left' | 'right';
  subject: Subject;
  copyPulseKey: number;
  isSelected: boolean;
}) {
  const gradientId = `tab-fillet-spec-${subject.toLowerCase()}-${side}`;

  return (
    <span className={`subject-tab-fillet subject-tab-fillet-${side}`} aria-hidden="true">
      <svg
        className="subject-tab-fillet-svg"
        viewBox="0 0 6 9"
        width="6"
        height="9"
        shapeRendering="geometricPrecision"
      >
        <defs>
          <linearGradient
            id={gradientId}
            x1="0.5"
            y1="2"
            x2="6"
            y2="7.5"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="var(--surface-specular)" stopOpacity="0" />
            <stop offset="42%" stopColor="var(--surface-specular)" stopOpacity="0" />
            <stop offset="100%" stopColor="var(--surface-specular)" stopOpacity="1" />
          </linearGradient>
        </defs>
        <path d={FILLET_FILL_PATH} className="subject-tab-fillet-fill" />
        <path
          d={FILLET_SPECULAR_PATH}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="1"
          className="subject-tab-fillet-specular"
        />
        <path
          d={FILLET_BORDER_PATH}
          fill="none"
          stroke="var(--surface-border-top)"
          strokeWidth="1"
          className="subject-tab-fillet-border"
        />
      </svg>
      {isSelected && copyPulseKey > 0 && (
        <svg
          key={`fillet-${side}-${copyPulseKey}`}
          className="subject-tab-fillet-flash"
          viewBox="0 0 6 9"
          width="6"
          height="9"
          shapeRendering="geometricPrecision"
        >
          <path d={FILLET_FILL_PATH} className="subject-tab-fillet-flash-dip" />
          <path d={FILLET_FILL_PATH} className="subject-tab-fillet-flash-glow" />
        </svg>
      )}
    </span>
  );
}

export const SubjectSelector = memo(function SubjectSelector({
  currentSubject,
  onSelectSubject,
  questionNumber,
  isAllSubjects = false,
  questionFlag,
  copyPulseKey,
}: SubjectSelectorProps) {
  const [lastNumbers, setLastNumbers] = useState<Record<Subject, number>>({
    Biology: currentSubject === 'Biology' && questionNumber !== null ? questionNumber : 1,
    Chemistry: currentSubject === 'Chemistry' && questionNumber !== null ? questionNumber : 1,
  });
  const [lastFlags, setLastFlags] = useState<Record<Subject, QuestionFlag | undefined>>({
    Biology: currentSubject === 'Biology' ? questionFlag : undefined,
    Chemistry: currentSubject === 'Chemistry' ? questionFlag : undefined,
  });

  if (questionNumber !== null && lastNumbers[currentSubject] !== questionNumber) {
    setLastNumbers((prev) => ({
      ...prev,
      [currentSubject]: questionNumber,
    }));
  }

  if (questionFlag && lastFlags[currentSubject] !== questionFlag) {
    setLastFlags((prev) => ({
      ...prev,
      [currentSubject]: questionFlag,
    }));
  }

  return (
    <div className={`subject-selector ${isAllSubjects ? 'subject-selector-all' : ''}`.trim()}>
      {SUBJECTS.map((subject, subjectIndex) => {
        const isSelected = currentSubject === subject;
        const isTabVisuallySelected = isSelected || isAllSubjects;
        const isTabNumberVisible = isSelected && questionNumber !== null;
        const tabNumber =
          isSelected && questionNumber !== null ? questionNumber : lastNumbers[subject];
        const isTabFlagged = isSelected && Boolean(questionFlag);
        const renderedFlag = (isSelected ? questionFlag : undefined) ?? lastFlags[subject];
        const tabShutterClass =
          isTabVisuallySelected && copyPulseKey > 0
            ? copyPulseKey % 2 === 1
              ? 'copy-tab-shutter-a'
              : 'copy-tab-shutter-b'
            : '';
        const tabTooltip = isAllSubjects ? `Focus on ${subject} only` : undefined;

        return (
          <div
            key={subject}
            className={`subject-tab ${
              isTabVisuallySelected ? 'subject-tab-active' : 'subject-tab-inactive'
            } ${isSelected ? 'subject-tab-current' : ''} ${
              isTabFlagged ? 'subject-tab-flagged' : ''
            } ${tabShutterClass}`.trim()}
          >
            <TabFillet
              side="left"
              subject={subject}
              copyPulseKey={copyPulseKey}
              isSelected={isTabVisuallySelected}
            />
            <TabFillet
              side="right"
              subject={subject}
              copyPulseKey={copyPulseKey}
              isSelected={isTabVisuallySelected}
            />
            <span className="subject-tab-clip">
              <span className="subject-tab-surface">
                <span className="subject-tab-surface-hover" aria-hidden="true" />
                <span className="subject-tab-surface-active" aria-hidden="true" />
                {isTabVisuallySelected && copyPulseKey > 0 && (
                  <span
                    key={`tab-flash-${copyPulseKey}`}
                    className="subject-tab-flash"
                    aria-hidden="true"
                  />
                )}
                {!isTabVisuallySelected && (
                  <EdgeLight
                    channel="copy"
                    channelSource="active-tab"
                    burstTiming="shutter"
                    className="edge-light-rim-no-bottom"
                  />
                )}
                <button
                  type="button"
                  aria-pressed={isTabVisuallySelected}
                  onClick={() => onSelectSubject(subject)}
                  data-tooltip={tabTooltip}
                  className="subject-tab-button"
                >
                  <span className="sr-only">
                    {subject}
                    {isTabFlagged && questionFlag ? ` (flagged ${questionFlag})` : ''}
                  </span>
                </button>

                <span className="subject-tab-title" aria-hidden="true">
                  {subject}
                </span>

                <span
                  className={`subject-tab-number ${
                    isTabNumberVisible ? 'subject-tab-number-visible' : 'subject-tab-number-hidden'
                  }`}
                  aria-hidden={!isTabNumberVisible}
                >
                  {isTabNumberVisible && <span className="sr-only"> Question </span>}
                  <RollingNumber value={tabNumber} align="right" />
                </span>
              </span>
            </span>
            <span
              className={`subject-tab-flag-ribbon ${
                renderedFlag ? `tab-flag-${renderedFlag}` : ''
              } ${isTabFlagged ? 'subject-tab-flag-ribbon-visible' : ''}`.trim()}
              aria-hidden="true"
            >
              <BookmarkRibbonIcon
                hollow={renderedFlag === 'gray'}
                className="h-[15px] w-[11px]"
              />
            </span>
            {subjectIndex === 1 && (
              <span className="subject-tab-merge-divider" aria-hidden="true" />
            )}
            <span className="subject-tab-seam" aria-hidden="true" />
            {isTabVisuallySelected && copyPulseKey > 0 && (
              <span
                key={`tab-seam-flash-${copyPulseKey}`}
                className="subject-tab-seam-flash"
                aria-hidden="true"
              />
            )}
          </div>
        );
      })}
    </div>
  );
});
