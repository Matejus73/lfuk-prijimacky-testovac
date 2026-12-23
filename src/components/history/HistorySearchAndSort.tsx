import { memo, useId, useState, type ReactNode } from 'react';
import type { HistorySort, PracticeFlagFilter, QuestionFlagColor } from '../../types.ts';
import {
  EMPTY_PRACTICE_FLAG_FILTER,
  type FlagSummaryItem,
} from '../../utils/scoringUtils.ts';
import { useMotionClass } from '../../utils/useAnimationHelpers.ts';
import { useListboxDropdown } from '../../utils/useListboxDropdown.ts';
import { ToggleSwitch } from '../common/ToggleSwitch.tsx';
import {
  BookmarkIcon,
  ChevronDownIcon,
  ReviseIcon,
  SearchIcon,
  SortAscendingIcon,
  SortBestKnownIcon,
  SortDescendingIcon,
  SortLeastKnownIcon,
} from '../common/Icons.tsx';

interface HistorySearchAndSortProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  sortOption: HistorySort;
  onSortChange: (sort: HistorySort) => void;
  usedFlags: FlagSummaryItem[];
  isRevisionMode?: boolean;
  isAllSubjects: boolean;
  onToggleAllSubjects: () => void;
  randomNext?: boolean;
  onToggleRandomNext?: () => void;
  randomRangeStart?: number;
  randomRangeEnd?: number;
  randomRangeMax?: number;
  onRandomRangeStartChange?: (value: number) => void;
  onRandomRangeEndChange?: (value: number) => void;
  practiceFlagFilter?: PracticeFlagFilter;
  onTogglePracticeAnyFlagged?: () => void;
  onTogglePracticeFlagColor?: (color: QuestionFlagColor) => void;
  adaptiveRevision?: boolean;
  onToggleAdaptiveRevision?: () => void;
  revisionUnknownCount?: number;
  revisionIncludeUnknown?: boolean;
  revisionFlagColors?: QuestionFlagColor[];
  onToggleRevisionUnknown?: () => void;
  onToggleRevisionFlagColor?: (color: QuestionFlagColor) => void;
}

interface SortOptionItem {
  value: HistorySort;
  label: string;
  ariaLabel: string;
  icon: ReactNode;
}

const SORT_OPTIONS: SortOptionItem[] = [
  {
    value: 'ascending',
    label: 'Ascending',
    ariaLabel: 'Order ascending',
    icon: <SortAscendingIcon className="sort-option-icon h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: 'descending',
    label: 'Descending',
    ariaLabel: 'Order descending',
    icon: <SortDescendingIcon className="sort-option-icon h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: 'least-known',
    label: 'Least known',
    ariaLabel: 'Rank from least known to best known',
    icon: <SortLeastKnownIcon className="sort-option-icon h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: 'most-known',
    label: 'Best known',
    ariaLabel: 'Rank from best known to least known',
    icon: <SortBestKnownIcon className="sort-option-icon h-3.5 w-3.5 shrink-0" />,
  },
];

export const HistorySearchAndSort = memo(function HistorySearchAndSort({
  searchQuery,
  onSearchChange,
  sortOption,
  onSortChange,
  usedFlags,
  isRevisionMode = false,
  isAllSubjects,
  onToggleAllSubjects,
  randomNext = false,
  onToggleRandomNext,
  randomRangeStart = 1,
  randomRangeEnd = 1,
  randomRangeMax = 1,
  onRandomRangeStartChange,
  onRandomRangeEndChange,
  practiceFlagFilter = EMPTY_PRACTICE_FLAG_FILTER,
  onTogglePracticeAnyFlagged,
  onTogglePracticeFlagColor,
  adaptiveRevision = true,
  onToggleAdaptiveRevision,
  revisionUnknownCount = 0,
  revisionIncludeUnknown = true,
  revisionFlagColors = [],
  onToggleRevisionUnknown,
  onToggleRevisionFlagColor,
}: HistorySearchAndSortProps) {
  const searchInputId = useId();
  const sortTriggerId = useId();
  const [focusedBound, setFocusedBound] = useState<'start' | 'end' | null>(null);
  const [draftValue, setDraftValue] = useState('');

  const selectedSortIndex = Math.max(
    SORT_OPTIONS.findIndex((option) => option.value === sortOption),
    0,
  );
  const selectedOption = SORT_OPTIONS[selectedSortIndex] ?? SORT_OPTIONS[0];
  const selectedLabelMotionClass = useMotionClass(selectedOption.value, 'fade', {
    variant: 'text',
  });

  const {
    isOpen,
    toggleOpen,
    closeAndFocusTrigger,
    dropdownRef,
    triggerRef,
    setOptionRef,
    handleTriggerKeyDown,
    handleOptionKeyDown,
  } = useListboxDropdown({
    optionCount: SORT_OPTIONS.length,
    selectedIndex: selectedSortIndex,
  });

  const handleSelectSort = (option: HistorySort) => {
    onSortChange(option);
    closeAndFocusTrigger();
  };

  const totalFlaggedCount = usedFlags.reduce((sum, item) => sum + item.count, 0);
  const isRangeOpen = isRevisionMode ? !adaptiveRevision : randomNext;
  if (!isRangeOpen && focusedBound !== null) {
    setFocusedBound(null);
  }
  const allPracticeFlagsSelected =
    !isRevisionMode &&
    usedFlags.length > 0 &&
    (practiceFlagFilter.anyFlagged ||
      usedFlags.every((flagItem) => practiceFlagFilter.flagColors.includes(flagItem.color)));

  const commitStartDraft = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && onRandomRangeStartChange) {
      onRandomRangeStartChange(parsed);
    }
    setFocusedBound(null);
  };

  const commitEndDraft = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && onRandomRangeEndChange) {
      onRandomRangeEndChange(parsed);
    }
    setFocusedBound(null);
  };

  const renderSortOptionButton = (option: SortOptionItem, index: number) => {
    const isSelected = option.value === selectedOption.value;
    return (
      <button
        key={option.value}
        ref={(element) => {
          setOptionRef(index, element);
        }}
        type="button"
        role="option"
        aria-selected={isSelected}
        onClick={() => handleSelectSort(option.value)}
        onKeyDown={(event) => handleOptionKeyDown(event, index)}
        className={`sort-menu-option flex w-full cursor-pointer items-center gap-2 px-2.5 py-1.5 text-left text-xs font-medium ${
          isSelected ? 'sort-menu-option-selected' : ''
        }`}
      >
        {option.icon}
        <span className="whitespace-nowrap">{option.label}</span>
      </button>
    );
  };

  return (
    <>
      <div className="history-controls-header">
        <h2 className="sr-only">Question history</h2>

      <div className="history-search-bar flex items-center gap-1.5">
        <label htmlFor={searchInputId} className="search-field relative min-w-0 flex-1">
          <span className="sr-only">Search question history</span>
          <span
            className="search-field-icon pointer-events-none absolute inset-y-0 left-1 flex items-center"
            aria-hidden="true"
          >
            <SearchIcon className="h-4 w-4" />
          </span>
          <input
            id={searchInputId}
            name="history-search"
            type="search"
            lang="sk"
            spellCheck={false}
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            aria-label="Search question history"
            className="search-line-input h-9 w-full pl-7 pr-1.5 text-sm text-gray-900"
          />
        </label>

        <div ref={dropdownRef} className="relative min-w-0 shrink-0">
          <button
            ref={triggerRef}
            id={sortTriggerId}
            type="button"
            aria-haspopup="listbox"
            aria-expanded={isOpen}
            aria-label={`Order: ${selectedOption.ariaLabel}`}
            onClick={toggleOpen}
            onKeyDown={handleTriggerKeyDown}
            className="sort-trigger flex h-9 cursor-pointer items-center gap-1.5 px-1.5 text-xs font-medium"
          >
            <span className={`flex min-w-0 items-center gap-1.5 ${selectedLabelMotionClass}`.trim()}>
              {selectedOption.icon}
              <span className="truncate whitespace-nowrap">{selectedOption.label}</span>
            </span>
            <span className={`history-chevron shrink-0 ${isOpen ? 'history-chevron-expanded' : ''}`}>
              <ChevronDownIcon className="h-3.5 w-3.5" />
            </span>
          </button>

          <div
            role="listbox"
            aria-labelledby={sortTriggerId}
            inert={!isOpen}
            aria-hidden={!isOpen}
            className={`sort-menu absolute right-0 top-full z-30 mt-2 flex min-w-full w-max flex-col gap-0.5 p-1 ${
              isOpen ? 'sort-menu-open' : ''
            }`.trim()}
          >
            {SORT_OPTIONS.map((option, index) => renderSortOptionButton(option, index))}
          </div>
        </div>
      </div>

      <div className="history-toolbar flex flex-col">
        <div className="history-toolbar-main flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
          <div className="history-prefs-group flex flex-wrap items-start gap-x-3 gap-y-1.5">
            {(isRevisionMode ? onToggleAdaptiveRevision : onToggleRandomNext) && (
              <div className="history-random-group flex flex-col items-start">
                {isRevisionMode
                  ? onToggleAdaptiveRevision && (
                      <ToggleSwitch
                        label="Revise"
                        size="wide"
                        checked={!adaptiveRevision}
                        onChange={onToggleAdaptiveRevision}
                        activeColor="random"
                        activeBadgeText="random"
                        inactiveBadgeText="adaptive"
                        ariaLabel={
                          adaptiveRevision
                            ? 'Adaptive revision active (click to switch to random)'
                            : 'Random revision active (click to switch to adaptive)'
                        }
                      />
                    )
                  : onToggleRandomNext && (
                      <ToggleSwitch
                        label="Random"
                        checked={randomNext}
                        onChange={onToggleRandomNext}
                        activeColor="random"
                        activeBadgeText="on"
                        inactiveBadgeText="off"
                        ariaLabel={
                          randomNext
                            ? 'Random next question enabled'
                            : 'History order navigation enabled'
                        }
                      />
                    )}

                <div
                  className={`history-range-drawer ${
                    isRangeOpen ? 'history-range-drawer-open' : ''
                  }`.trim()}
                  inert={!isRangeOpen}
                  aria-hidden={!isRangeOpen}
                >
                  <div className="history-range-drawer-inner">
                    <div
                      className="history-range-row flex items-center gap-1"
                      data-tooltip="Random range"
                    >
                      <input
                        type="number"
                        name="history-random-range-start"
                        disabled={!isRangeOpen}
                        tabIndex={isRangeOpen ? 0 : -1}
                        min={1}
                        max={randomRangeEnd}
                        value={
                          isRangeOpen && focusedBound === 'start'
                            ? draftValue
                            : randomRangeStart
                        }
                        onFocus={() => {
                          setFocusedBound('start');
                          setDraftValue(String(randomRangeStart));
                        }}
                        onChange={(event) => {
                          const raw = event.target.value;
                          setDraftValue(raw);
                          if (raw.trim() === '' || !onRandomRangeStartChange) return;
                          const parsed = Number(raw);
                          if (
                            Number.isFinite(parsed) &&
                            parsed >= 1 &&
                            parsed <= randomRangeEnd
                          ) {
                            onRandomRangeStartChange(parsed);
                          }
                        }}
                        onBlur={() => commitStartDraft(draftValue)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.currentTarget.blur();
                          }
                        }}
                        aria-label="First random question"
                        className="history-range-input"
                      />
                      <span className="history-range-sep" aria-hidden="true">
                        –
                      </span>
                      <input
                        type="number"
                        name="history-random-range-end"
                        disabled={!isRangeOpen}
                        tabIndex={isRangeOpen ? 0 : -1}
                        min={randomRangeStart}
                        max={randomRangeMax}
                        value={
                          isRangeOpen && focusedBound === 'end' ? draftValue : randomRangeEnd
                        }
                        onFocus={() => {
                          setFocusedBound('end');
                          setDraftValue(String(randomRangeEnd));
                        }}
                        onChange={(event) => {
                          const raw = event.target.value;
                          setDraftValue(raw);
                          if (raw.trim() === '' || !onRandomRangeEndChange) return;
                          const parsed = Number(raw);
                          if (
                            Number.isFinite(parsed) &&
                            parsed >= randomRangeStart &&
                            parsed <= randomRangeMax
                          ) {
                            onRandomRangeEndChange(parsed);
                          }
                        }}
                        onBlur={() => commitEndDraft(draftValue)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.currentTarget.blur();
                          }
                        }}
                        aria-label="Last random question"
                        className="history-range-input"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            <ToggleSwitch
              label="All subjects"
              checked={isAllSubjects}
              onChange={onToggleAllSubjects}
              activeColor={isRevisionMode ? 'revision' : 'highlight'}
              activeBadgeText="on"
              inactiveBadgeText="off"
              ariaLabel={
                isAllSubjects
                  ? 'All subjects on: Biology and Chemistry combined'
                  : 'All subjects off: single subject only'
              }
            />
          </div>

          {isRevisionMode
            ? (revisionUnknownCount > 0 || usedFlags.length > 0) && (
                <div
                  className="history-flag-filters flex flex-wrap items-center gap-1"
                  role="group"
                  aria-label="Revision sources"
                >
                  <button
                    type="button"
                    onClick={onToggleRevisionUnknown}
                    disabled={revisionUnknownCount === 0}
                    aria-pressed={revisionIncludeUnknown}
                    data-tooltip={`Not-known (${revisionUnknownCount})`}
                    aria-label={`Include not-known questions (${revisionUnknownCount})`}
                    className={`history-flag-btn history-flag-btn-unknown ${
                      revisionIncludeUnknown ? 'history-flag-btn-selected' : ''
                    }`.trim()}
                  >
                    <ReviseIcon className="h-3.5 w-3.5" strokeWidth={2.2} />
                  </button>

                  {usedFlags.length > 0 && (
                    <span className="history-flag-divider" aria-hidden="true" />
                  )}

                  {usedFlags.map((flagItem) => {
                    const isSelected = revisionFlagColors.includes(flagItem.color);
                    return (
                      <button
                        key={flagItem.color}
                        type="button"
                        onClick={() => onToggleRevisionFlagColor?.(flagItem.color)}
                        aria-pressed={isSelected}
                        data-tooltip={`${flagItem.label} flag (${flagItem.count})`}
                        aria-label={`Include ${flagItem.label.toLowerCase()} flagged questions (${flagItem.count})`}
                        className={`history-flag-btn history-flag-btn-color flag-color-circle-${flagItem.color} ${
                          isSelected ? 'history-flag-btn-selected' : ''
                        }`.trim()}
                      >
                        <BookmarkIcon
                          filled={isSelected}
                          className="h-3.5 w-3.5"
                          strokeWidth={2.2}
                        />
                      </button>
                    );
                  })}
                </div>
              )
            : usedFlags.length > 0 && (
                <div
                  className="history-flag-filters flex flex-wrap items-center gap-1"
                  role="group"
                  aria-label="Filter by flag"
                >
                  <button
                    type="button"
                    onClick={onTogglePracticeAnyFlagged}
                    aria-pressed={allPracticeFlagsSelected}
                    data-tooltip={`All flagged (${totalFlaggedCount})`}
                    aria-label={`Filter by all flagged questions (${totalFlaggedCount})`}
                    className={`history-flag-btn history-flag-btn-any ${
                      allPracticeFlagsSelected ? 'history-flag-btn-selected' : ''
                    }`.trim()}
                  >
                    <BookmarkIcon
                      filled={allPracticeFlagsSelected}
                      className="h-3.5 w-3.5"
                      strokeWidth={2.2}
                    />
                  </button>

                  <span className="history-flag-divider" aria-hidden="true" />

                  {usedFlags.map((flagItem) => {
                    const isSelected =
                      allPracticeFlagsSelected ||
                      practiceFlagFilter.flagColors.includes(flagItem.color);
                    return (
                      <button
                        key={flagItem.color}
                        type="button"
                        onClick={() => onTogglePracticeFlagColor?.(flagItem.color)}
                        aria-pressed={isSelected}
                        data-tooltip={`${flagItem.label} flag (${flagItem.count})`}
                        aria-label={`Filter by ${flagItem.label.toLowerCase()} flag (${flagItem.count})`}
                        className={`history-flag-btn history-flag-btn-color flag-color-circle-${flagItem.color} ${
                          isSelected ? 'history-flag-btn-selected' : ''
                        }`.trim()}
                      >
                        <BookmarkIcon
                          filled={isSelected}
                          className="h-3.5 w-3.5"
                          strokeWidth={2.2}
                        />
                      </button>
                    );
                  })}
                </div>
              )}
        </div>

      </div>
      </div>
    </>
  );
});
