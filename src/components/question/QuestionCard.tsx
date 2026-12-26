import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { ALL_FLAG_COLOR_OPTIONS, FLAG_COLOR_OPTIONS } from '../../constants/flags.ts';
import type {
  CopyStatus,
  EditableQuestion,
  ForcedKnowledgeState,
  Option,
  Question,
  QuestionEditDiff,
  QuestionFlag,
  QuestionFlagColor,
  QuestionStats,
  Subject,
} from '../../types.ts';
import { getKnowledgeLabel, getRealKnowledgeState } from '../../utils/scoringUtils.ts';
import {
  useMotionClass,
  useMotionRef,
  type MotionDirection,
} from '../../utils/useAnimationHelpers.ts';
import { IconButton } from '../common/IconButton.tsx';
import {
  AlmostIcon,
  AskIcon,
  BookmarkIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  CopyIcon,
  EditIcon,
  ModifiedIcon,
  ReviseIcon,
} from '../common/Icons.tsx';
import { FieldResizeHandle } from './FieldResizeHandle.tsx';
import { QuestionNavigation } from './QuestionNavigation.tsx';
import { QuestionOptionList } from './QuestionOptionList.tsx';

const SourceImageSlot = lazy(() =>
  import('./SourceImageSlot.tsx').then((mod) => ({ default: mod.SourceImageSlot })),
);

export interface QuestionCardEmptyState {
  title: string;
  description: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

interface QuestionCardProps {
  currentSubject: Subject;
  currentQuestion: Question;
  questionStats?: QuestionStats;
  displayedOptions: Option[];
  orderedOptions: Option[];
  selectedLabels: string[];
  isEvaluated: boolean;
  onToggleOption: (label: string) => void;
  questionFlag?: QuestionFlag;
  onSetQuestionFlag: (flag: QuestionFlag | undefined) => void;
  copyStatus: CopyStatus;
  onCopy: () => void;
  isEditing: boolean;
  onToggleEdit: () => void;
  editingQuestion: EditableQuestion | null;
  editingForcedState?: ForcedKnowledgeState;
  editDiff: QuestionEditDiff;
  onChangeQuestionText: (text: string) => void;
  onToggleOptionCorrect: (index: number, isCorrect: boolean) => void;
  onChangeOptionText: (index: number, text: string) => void;
  onSelectEditingForcedState: (nextState: ForcedKnowledgeState | undefined) => void;
  editError: string;
  onResetCorrection: () => void;
  onCancelCorrection: () => void;
  onSaveCorrection: () => void;
  onPrev: () => void;
  isPrevDisabled: boolean;
  onNext: () => void;
  isNextDisabled: boolean;
  onCheckAnswer: () => void;
  onTryAgain: () => void;
  copyPulseKey: number;
  emptyState?: QuestionCardEmptyState | null;
  navigationDirection?: MotionDirection;
  isRevisionMode?: boolean;
  contentOnly?: boolean;
  isReleaseVersion?: boolean;
  isAskModeActive?: boolean;
  onToggleAskMode?: () => void;
  askButtonRef?: RefObject<HTMLButtonElement | null>;
}

const SUBJECT_ORDER: Record<Subject, number> = {
  Biology: 0,
  Chemistry: 1,
};

const FORCED_SECTION_OPTIONS: Array<{
  value: ForcedKnowledgeState;
  label: string;
}> = [
  { value: 'knows', label: 'Knows' },
  { value: 'almost', label: 'Almost knows' },
  { value: 'doesnt-know', label: "Doesn't know" },
];

export const QuestionCard = memo(function QuestionCard({
  currentSubject,
  currentQuestion,
  questionStats,
  displayedOptions,
  orderedOptions,
  selectedLabels,
  isEvaluated,
  onToggleOption,
  questionFlag,
  onSetQuestionFlag,
  copyStatus,
  onCopy,
  isEditing,
  onToggleEdit,
  editingQuestion,
  editingForcedState,
  editDiff,
  onChangeQuestionText,
  onToggleOptionCorrect,
  onChangeOptionText,
  onSelectEditingForcedState,
  editError,
  onResetCorrection,
  onCancelCorrection,
  onSaveCorrection,
  onPrev,
  isPrevDisabled,
  onNext,
  isNextDisabled,
  onCheckAnswer,
  onTryAgain,
  copyPulseKey,
  emptyState = null,
  navigationDirection = 'fade',
  isRevisionMode = false,
  contentOnly = false,
  isReleaseVersion = false,
  isAskModeActive = false,
  onToggleAskMode,
  askButtonRef,
}: QuestionCardProps) {
  const [areSourceImagesHidden, setAreSourceImagesHidden] = useState(false);
  const [isEditScrolled, setIsEditScrolled] = useState(false);
  const [editScrollbarWidth, setEditScrollbarWidth] = useState(0);
  const [lastEditError, setLastEditError] = useState(editError);
  if (editError && editError !== lastEditError) {
    setLastEditError(editError);
  }
  const [editFieldSizes, setEditFieldSizes] = useState<{
    questionHeight: number;
    optionHeight: number;
    bottomGap: number;
  } | null>(null);
  const currentQuestionKey = `${currentSubject}:${currentQuestion.id}`;
  const [fieldCustomHeights, setFieldCustomHeights] = useState<{
    questionKey: string;
    questionHeight: number | null;
    optionHeights: Record<string, number>;
  }>({
    questionKey: currentQuestionKey,
    questionHeight: null,
    optionHeights: {},
  });
  const [resolvedSourceImages, setResolvedSourceImages] = useState<{
    key: string;
    questionImage?: string;
    answerKeyImage?: string;
  } | null>(null);

  const editShellRef = useRef<HTMLDivElement>(null);
  const editScrollBodyRef = useRef<HTMLDivElement>(null);
  const editContentRef = useRef<HTMLDivElement>(null);
  const editScrollRafRef = useRef<number | null>(null);
  const editSizeRafRef = useRef<number | null>(null);
  const sourceImagesRef = useRef<HTMLDivElement>(null);
  const imagesToggleRef = useRef<HTMLDivElement>(null);
  const sectionOverrideRef = useRef<HTMLDivElement>(null);
  const flagControlRef = useRef<HTMLDivElement>(null);
  const currentFlagContextKey = `${currentSubject}:${currentQuestion.id}:${isEditing ? 1 : 0}`;
  const [openFlagContextKey, setOpenFlagContextKey] = useState<string | null>(null);
  const isFlagMenuOpen = openFlagContextKey === currentFlagContextKey;

  const contentTriggerKey = `${isRevisionMode ? 'rev' : 'prac'}:${currentSubject}:${
    emptyState ? 'empty' : currentQuestion.id
  }`;
  const contentMotionRef = useMotionRef<HTMLDivElement>(contentTriggerKey, navigationDirection, {
    enabled: !isEditing,
    orderKey: currentSubject,
    orderValue: SUBJECT_ORDER[currentSubject],
  });
  const setEditContentNode = useCallback(
    (node: HTMLDivElement | null) => {
      editContentRef.current = node;
      const cleanup = contentMotionRef(node);
      return () => {
        if (editContentRef.current === node) {
          editContentRef.current = null;
        }
        if (typeof cleanup === 'function') {
          cleanup();
        }
      };
    },
    [contentMotionRef],
  );

  const shutterClass =
    copyPulseKey > 0
      ? copyPulseKey % 2 === 1
        ? 'copy-card-shutter-a'
        : 'copy-card-shutter-b'
      : '';

  const copyTitle =
    copyStatus === 'copied' ? 'Copied' : copyStatus === 'failed' ? 'Copy failed' : 'Copy question';
  const editTitle = isEditing ? 'Close editor' : 'Edit question';
  const imagesToggleText = areSourceImagesHidden ? 'Reference images' : 'Hide Images';
  const imagesToggleMotionClass = useMotionClass(imagesToggleText, 'fade', { variant: 'text' });

  const realState = getRealKnowledgeState(questionStats);
  const isAutoSectionSelected = editingForcedState === undefined;

  const activeSubject = editingQuestion?.subject ?? currentQuestion.subject;
  const activeQuestionId = editingQuestion?.id ?? currentQuestion.id;
  const sourceImagesKey = `${activeSubject}:${activeQuestionId}`;
  const currentSourceImages =
    isEditing && !isReleaseVersion && resolvedSourceImages?.key === sourceImagesKey
      ? resolvedSourceImages
      : null;
  const questionImage = currentSourceImages?.questionImage;
  const answerKeyImage = currentSourceImages?.answerKeyImage;
  const hasSourceImages = Boolean(questionImage || answerKeyImage);
  const showSourceImages = isEditing && !areSourceImagesHidden && hasSourceImages;
  const showImagesToggle = isEditing && hasSourceImages;
  const optionCount = Math.max(
    editingQuestion?.options.length ?? currentQuestion.options.length,
    1,
  );

  useEffect(() => {
    if (!isEditing || isReleaseVersion) return;
    let cancelled = false;

    void import('../../utils/sourceImageUtils.ts').then(
      ({ getQuestionSourceImages, preloadSourceImage }) => {
        if (cancelled) return;
        const images = getQuestionSourceImages(activeSubject, activeQuestionId);
        setResolvedSourceImages({
          key: sourceImagesKey,
          questionImage: images.questionImage,
          answerKeyImage: images.answerKeyImage,
        });
        if (images.questionImage) {
          void preloadSourceImage(images.questionImage);
        }
        if (images.answerKeyImage) {
          void preloadSourceImage(images.answerKeyImage);
        }
      },
    );

    return () => {
      cancelled = true;
    };
  }, [activeQuestionId, activeSubject, isEditing, isReleaseVersion, sourceImagesKey]);

  useEffect(() => {
    if (!isFlagMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (flagControlRef.current && !flagControlRef.current.contains(event.target as Node)) {
        if (questionFlag === 'gray') {
          onSetQuestionFlag(undefined);
        }
        setOpenFlagContextKey(null);
      }
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (questionFlag === 'gray') {
          onSetQuestionFlag(undefined);
        }
        setOpenFlagContextKey(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFlagMenuOpen, onSetQuestionFlag, questionFlag]);

  const handleToggleFlagMenu = () => {
    if (isFlagMenuOpen) {
      if (questionFlag === 'gray') {
        onSetQuestionFlag(undefined);
      }
      setOpenFlagContextKey(null);
      return;
    }

    if (!questionFlag) {
      onSetQuestionFlag('gray');
    }
    setOpenFlagContextKey(currentFlagContextKey);
  };

  const handleSelectFlagColor = (color: QuestionFlagColor) => {
    onSetQuestionFlag(color);
  };

  const handleClearFlag = () => {
    onSetQuestionFlag(undefined);
    setOpenFlagContextKey(null);
  };

  const totalTrayItems = FLAG_COLOR_OPTIONS.length + 1;

  const extraAssignedFlag =
    questionFlag &&
    questionFlag !== 'gray' &&
    !FLAG_COLOR_OPTIONS.some((option) => option.value === questionFlag)
      ? ALL_FLAG_COLOR_OPTIONS.find((option) => option.value === questionFlag)
      : undefined;
  const editFlagOptions = extraAssignedFlag
    ? [...FLAG_COLOR_OPTIONS, extraAssignedFlag]
    : FLAG_COLOR_OPTIONS;

  const computeEditFieldSizes = useCallback(() => {
    const shell = editShellRef.current;
    if (!shell) return;

    const shellHeight = shell.clientHeight;
    if (shellHeight <= 0) return;

    const rootFontSize =
      Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const viewportHeight = window.innerHeight;
    const editGapPx = Math.min(
      Math.max(viewportHeight * 0.0115, 0.5 * rootFontSize),
      0.875 * rootFontSize,
    );
    const questionLabelOffset = Math.round(rootFontSize * 0.4375);
    const topInputGap = editGapPx + questionLabelOffset;
    const bottomGap = Math.round(topInputGap * 1.3);

    const spacerHeight = Math.round(rootFontSize * 1.75);
    const imagesHeight = areSourceImagesHidden ? 0 : (sourceImagesRef.current?.offsetHeight ?? 0);
    const toggleHeight = imagesToggleRef.current?.offsetHeight ?? 0;
    const sectionHeight = sectionOverrideRef.current?.offsetHeight ?? 0;
    const topReservedHeight =
      (hasSourceImages ? imagesHeight + toggleHeight : spacerHeight) + sectionHeight;

    const totalGapHeight = optionCount * editGapPx;
    const safetyBuffer = 4;
    const availableForFields =
      shellHeight -
      topReservedHeight -
      totalGapHeight -
      questionLabelOffset -
      bottomGap -
      safetyBuffer;

    const questionShare = 1.4;
    const totalShares = questionShare + optionCount;
    const questionHeight = Math.max(
      44,
      Math.floor((availableForFields * questionShare) / totalShares),
    );
    const optionHeight = Math.max(34, Math.floor(availableForFields / totalShares));

    setEditFieldSizes((prev) =>
      prev &&
      prev.questionHeight === questionHeight &&
      prev.optionHeight === optionHeight &&
      prev.bottomGap === bottomGap
        ? prev
        : { questionHeight, optionHeight, bottomGap },
    );
  }, [areSourceImagesHidden, hasSourceImages, optionCount]);

  useLayoutEffect(() => {
    if (!isEditing) return;
    computeEditFieldSizes();
    const shell = editShellRef.current;
    if (!shell || typeof ResizeObserver === 'undefined') return;

    const scheduleMeasure = () => {
      if (editSizeRafRef.current !== null) return;
      editSizeRafRef.current = window.requestAnimationFrame(() => {
        editSizeRafRef.current = null;
        computeEditFieldSizes();
      });
    };

    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(shell);
    if (sourceImagesRef.current) {
      observer.observe(sourceImagesRef.current);
    }
    if (imagesToggleRef.current) {
      observer.observe(imagesToggleRef.current);
    }
    if (sectionOverrideRef.current) {
      observer.observe(sectionOverrideRef.current);
    }

    return () => {
      if (editSizeRafRef.current !== null) {
        window.cancelAnimationFrame(editSizeRafRef.current);
        editSizeRafRef.current = null;
      }
      observer.disconnect();
    };
  }, [computeEditFieldSizes, isEditing, questionImage, answerKeyImage]);

  const updateEditScrollMetrics = useCallback(() => {
    const container = editScrollBodyRef.current;
    if (!container || !isEditing) {
      setIsEditScrolled(false);
      setEditScrollbarWidth(0);
      return;
    }
    const nextScrolled = container.scrollTop > 1;
    const nextScrollbarWidth = Math.max(0, container.offsetWidth - container.clientWidth);
    setIsEditScrolled((prev) => (prev !== nextScrolled ? nextScrolled : prev));
    setEditScrollbarWidth((prev) => (prev !== nextScrollbarWidth ? nextScrollbarWidth : prev));
  }, [isEditing]);

  useLayoutEffect(() => {
    const container = editScrollBodyRef.current;
    const content = editContentRef.current;
    if (!container || !isEditing) {
      setIsEditScrolled(false);
      setEditScrollbarWidth(0);
      return;
    }

    updateEditScrollMetrics();
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(updateEditScrollMetrics);
    observer.observe(container);
    if (content) {
      observer.observe(content);
    }

    return () => {
      observer.disconnect();
    };
  }, [
    areSourceImagesHidden,
    activeQuestionId,
    activeSubject,
    isEditing,
    updateEditScrollMetrics,
  ]);

  useLayoutEffect(() => {
    if (isEditing && editScrollBodyRef.current) {
      editScrollBodyRef.current.scrollTop = 0;
    }
  }, [currentQuestion.id, currentSubject, isEditing]);

  useEffect(
    () => () => {
      if (editScrollRafRef.current !== null) {
        window.cancelAnimationFrame(editScrollRafRef.current);
      }
    },
    [],
  );

  const handleEditBodyScroll = useCallback(() => {
    if (editScrollRafRef.current !== null) return;
    editScrollRafRef.current = window.requestAnimationFrame(() => {
      editScrollRafRef.current = null;
      const el = editScrollBodyRef.current;
      if (!el) return;
      const nextScrolled = el.scrollTop > 1;
      setIsEditScrolled((prev) => (prev !== nextScrolled ? nextScrolled : prev));
    });
  }, []);

  const questionValue =
    isEditing && editingQuestion ? editingQuestion.question : currentQuestion.question;

  const activeCustomQuestionHeight =
    isEditing && fieldCustomHeights.questionKey === currentQuestionKey
      ? fieldCustomHeights.questionHeight
      : null;
  const activeCustomOptionHeights =
    isEditing && fieldCustomHeights.questionKey === currentQuestionKey
      ? fieldCustomHeights.optionHeights
      : undefined;

  const handleResizeQuestionField = useCallback(
    (nextHeight: number | null) => {
      setFieldCustomHeights((prev) => ({
        questionKey: currentQuestionKey,
        questionHeight: nextHeight,
        optionHeights: prev.questionKey === currentQuestionKey ? prev.optionHeights : {},
      }));
    },
    [currentQuestionKey],
  );

  const handleResizeOptionField = useCallback(
    (label: string, nextHeight: number | null) => {
      setFieldCustomHeights((prev) => {
        const baseOptions = prev.questionKey === currentQuestionKey ? prev.optionHeights : {};
        const nextOptions = { ...baseOptions };
        if (nextHeight === null) {
          delete nextOptions[label];
        } else {
          nextOptions[label] = nextHeight;
        }
        return {
          questionKey: currentQuestionKey,
          questionHeight: prev.questionKey === currentQuestionKey ? prev.questionHeight : null,
          optionHeights: nextOptions,
        };
      });
    },
    [currentQuestionKey],
  );

  const shellStyle = {
    ...(editFieldSizes
      ? {
          '--edit-question-height': `${editFieldSizes.questionHeight}px`,
          '--edit-option-height': `${editFieldSizes.optionHeight}px`,
          '--edit-bottom-gap': `${editFieldSizes.bottomGap}px`,
        }
      : {}),
    ...(editScrollbarWidth > 0 ? { '--card-scrollbar-w': `${editScrollbarWidth}px` } : {}),
  } as CSSProperties;

  const cardInner = (
    <>
      {copyPulseKey > 0 && (
        <div
          key={`flash-${copyPulseKey}`}
          className="copy-card-flash pointer-events-none absolute inset-0 rounded-xl"
          aria-hidden="true"
        />
      )}

      {!emptyState && (
        <div className="question-card-actions" data-ask-ignore="true">
          <div ref={flagControlRef} className="flag-action-wrap">
            <div
              className={`flag-color-tray ${isFlagMenuOpen ? 'flag-color-tray-open' : ''}`}
              inert={!isFlagMenuOpen}
              aria-hidden={!isFlagMenuOpen}
            >
              {FLAG_COLOR_OPTIONS.map((option, index) => {
                const isColorSelected = questionFlag === option.value;
                const reverseIndex = totalTrayItems - 1 - index;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => handleSelectFlagColor(option.value)}
                    disabled={!isFlagMenuOpen}
                    tabIndex={isFlagMenuOpen ? 0 : -1}
                    data-tooltip={`${option.label} flag`}
                    aria-label={`Flag question ${option.label.toLowerCase()}`}
                    aria-pressed={isColorSelected}
                    style={
                      {
                        '--flag-idx': index,
                        '--flag-reverse-idx': reverseIndex,
                      } as CSSProperties
                    }
                    className={`flag-color-circle flag-color-circle-${option.value} ${
                      isColorSelected ? 'flag-color-circle-selected' : ''
                    }`.trim()}
                  />
                );
              })}

              <button
                type="button"
                onClick={handleClearFlag}
                disabled={!isFlagMenuOpen}
                tabIndex={isFlagMenuOpen ? 0 : -1}
                data-tooltip="Remove flag"
                aria-label="Remove flag"
                style={
                  {
                    '--flag-idx': FLAG_COLOR_OPTIONS.length,
                    '--flag-reverse-idx': 0,
                  } as CSSProperties
                }
                className="flag-clear-circle"
              >
                <CloseIcon className="h-3 w-3" strokeWidth={2.75} />
              </button>
            </div>

            <button
              type="button"
              onClick={handleToggleFlagMenu}
              data-tooltip={
                isFlagMenuOpen
                  ? 'Apply and close'
                  : questionFlag
                    ? 'Edit flag'
                    : 'Flag question'
              }
              aria-label={
                isFlagMenuOpen
                  ? 'Apply flag and close'
                  : questionFlag
                    ? 'Change or remove flag'
                    : 'Flag question'
              }
              aria-expanded={isFlagMenuOpen}
              className={`icon-btn flag-trigger-btn flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center shadow-2xs ${isFlagMenuOpen ? 'flag-trigger-btn-open' : ''}`.trim()}
            >
              <BookmarkIcon />
            </button>
          </div>

          {onToggleAskMode && !isEditing && (
            <button
              ref={askButtonRef}
              type="button"
              onClick={onToggleAskMode}
              data-tooltip={
                isAskModeActive
                  ? 'Exit Ask mode (Esc)'
                  : 'Ask: click option, word, or Shift+click multiple'
              }
              aria-label={isAskModeActive ? 'Exit Ask mode' : 'Ask about this question'}
              aria-pressed={isAskModeActive}
              className={`icon-btn ask-trigger-btn flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center shadow-2xs ${
                isAskModeActive ? 'ask-trigger-btn-active' : ''
              }`.trim()}
            >
              <AskIcon />
            </button>
          )}

          <IconButton
            onClick={onCopy}
            title={copyTitle}
            ariaLabel={copyTitle}
            isActive={copyStatus === 'copied'}
            activeTone="copy"
          >
            <CopyIcon />
          </IconButton>
          {!isReleaseVersion && (
            <IconButton
              onClick={onToggleEdit}
              title={editTitle}
              ariaLabel={editTitle}
              ariaPressed={isEditing}
              isActive={isEditing}
              activeTone="edit"
            >
              <EditIcon />
            </IconButton>
          )}
        </div>
      )}

      <div data-card-morph-body="" className="flex min-h-0 flex-1 flex-col">
        <div
          ref={editShellRef}
          style={shellStyle}
          className="relative flex min-h-0 flex-1 flex-col"
        >
        <div
          ref={editScrollBodyRef}
          onScroll={isEditing ? handleEditBodyScroll : undefined}
          className={`relative flex min-h-0 flex-1 flex-col ${
            isEditing ? 'question-card-body-editing' : 'question-card-body'
          }`}
        >
          {emptyState ? (
            <div ref={contentMotionRef} className="question-empty-state">
              <span className="question-empty-icon" aria-hidden="true">
                <ReviseIcon className="h-5 w-5" />
              </span>
              <h2 className="question-empty-title">{emptyState.title}</h2>
              <p className="question-empty-description">{emptyState.description}</p>
              {(emptyState.secondaryActionLabel || emptyState.primaryActionLabel) && (
                <div className="question-empty-actions">
                  {emptyState.secondaryActionLabel && emptyState.onSecondaryAction && (
                    <button
                      type="button"
                      onClick={emptyState.onSecondaryAction}
                      className="question-empty-btn question-empty-btn-secondary cursor-pointer"
                    >
                      {emptyState.secondaryActionLabel}
                    </button>
                  )}
                  {emptyState.primaryActionLabel && emptyState.onPrimaryAction && (
                    <button
                      type="button"
                      onClick={emptyState.onPrimaryAction}
                      className="question-empty-btn question-empty-btn-primary cursor-pointer"
                    >
                      {emptyState.primaryActionLabel}
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              <div
                className={`edit-actions-spacer shrink-0 ${
                  isEditing && !hasSourceImages ? 'edit-actions-spacer-open' : ''
                }`}
                aria-hidden="true"
              >
                <div className="edit-actions-spacer-inner">
                  <div className="h-7" />
                </div>
              </div>

              <div
                ref={setEditContentNode}
                className={`flex flex-1 flex-col ${isEditing ? 'shrink-0' : 'min-h-0'}`}
              >
                {/* Source images morphing drawer */}
                <div
                  className={`edit-source-drawer shrink-0 ${
                    showSourceImages ? 'edit-source-drawer-open' : ''
                  }`}
                  inert={!showSourceImages}
                  aria-hidden={!showSourceImages}
                >
                  <div className="edit-source-drawer-inner">
                    {hasSourceImages && (
                      <div ref={sourceImagesRef} className="edit-source-images">
                        <div className="edit-source-grid">
                          <Suspense fallback={null}>
                            {questionImage && (
                              <div className="edit-source-col-question">
                                <SourceImageSlot
                                  key={questionImage}
                                  src={questionImage}
                                  alt="Original question source"
                                  variant="question"
                                  placeholderLabel="Loading question image..."
                                />
                              </div>
                            )}
                            {answerKeyImage && (
                              <div className="edit-source-col-key">
                                <SourceImageSlot
                                  key={answerKeyImage}
                                  src={answerKeyImage}
                                  alt="Original answer key source"
                                  variant="key"
                                  placeholderLabel="Loading answer key..."
                                />
                              </div>
                            )}
                          </Suspense>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Boxless divider label + collapse / expand arrow under source images */}
                <div
                  className={`edit-images-toggle-drawer shrink-0 ${
                    showImagesToggle ? 'edit-images-toggle-drawer-open' : ''
                  }`}
                  inert={!showImagesToggle}
                  aria-hidden={!showImagesToggle}
                >
                  <div className="edit-images-toggle-drawer-inner">
                    {hasSourceImages && (
                      <div
                        ref={imagesToggleRef}
                        className={`edit-images-toggle-row ${
                          areSourceImagesHidden ? 'edit-images-toggle-row-collapsed' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setAreSourceImagesHidden((prev) => !prev)}
                          disabled={!showImagesToggle}
                          tabIndex={showImagesToggle ? 0 : -1}
                          aria-label={areSourceImagesHidden ? 'Show reference images' : 'Hide reference images'}
                          aria-expanded={!areSourceImagesHidden}
                          className="edit-images-toggle-btn"
                        >
                          <span className="edit-images-toggle-divider">
                            <span className={`edit-images-toggle-label ${imagesToggleMotionClass}`.trim()}>
                              {imagesToggleText}
                            </span>
                          </span>
                          <span
                            className={`edit-images-toggle-chevron ${
                              areSourceImagesHidden ? '' : 'edit-images-toggle-chevron-expanded'
                            }`}
                            aria-hidden="true"
                          >
                            <ChevronDownIcon className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Section override & flag arrays above the Question label */}
                <div
                  className={`edit-section-drawer shrink-0 ${
                    isEditing ? 'edit-section-drawer-open' : ''
                  }`}
                  inert={!isEditing}
                  aria-hidden={!isEditing}
                >
                  <div className="edit-section-drawer-inner">
                    <div ref={sectionOverrideRef} className="edit-section-bar">
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="edit-section-label">Section:</span>
                        <div className="edit-section-buttons" role="group" aria-label="Question section">
                          {FORCED_SECTION_OPTIONS.map((option) => {
                            const isSectionSelected = editingForcedState === option.value;
                            return (
                              <button
                                key={option.value}
                                type="button"
                                onClick={() =>
                                  onSelectEditingForcedState(
                                    isSectionSelected ? undefined : option.value,
                                  )
                                }
                                disabled={!isEditing}
                                tabIndex={isEditing ? 0 : -1}
                                data-tooltip={
                                  isSectionSelected ? `Forced: ${option.label}` : `Force ${option.label}`
                                }
                                aria-label={
                                  isSectionSelected
                                    ? `${option.label} (forced) — click to return to Auto`
                                    : `Force section: ${option.label}`
                                }
                                aria-pressed={isSectionSelected}
                                className={`edit-section-circle edit-section-circle-${option.value} ${
                                  isSectionSelected ? 'edit-section-circle-selected' : ''
                                }`.trim()}
                              >
                                {option.value === 'knows' ? (
                                  <CheckIcon className="h-3 w-3" strokeWidth={3} />
                                ) : option.value === 'almost' ? (
                                  <AlmostIcon className="h-3 w-3" strokeWidth={2.5} />
                                ) : (
                                  <CloseIcon className="h-3 w-3" strokeWidth={3} />
                                )}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => onSelectEditingForcedState(undefined)}
                            disabled={!isEditing}
                            tabIndex={isEditing ? 0 : -1}
                            data-tooltip={`Auto (${getKnowledgeLabel(realState)})`}
                            aria-label={`Auto section (${getKnowledgeLabel(realState)})`}
                            aria-pressed={isAutoSectionSelected}
                            className={`edit-section-auto-btn edit-section-auto-${realState} ${
                              isAutoSectionSelected ? 'edit-section-auto-selected' : ''
                            }`.trim()}
                          >
                            auto
                          </button>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="edit-section-label">Flag:</span>
                        <div className="edit-flag-circles" role="group" aria-label="Question flag">
                          {editFlagOptions.map((option) => {
                            const isColorSelected = questionFlag === option.value;
                            return (
                              <button
                                key={option.value}
                                type="button"
                                onClick={() =>
                                  onSetQuestionFlag(isColorSelected ? undefined : option.value)
                                }
                                disabled={!isEditing}
                                tabIndex={isEditing ? 0 : -1}
                                data-tooltip={
                                  isColorSelected
                                    ? `Remove ${option.label.toLowerCase()} flag`
                                    : `${option.label} flag`
                                }
                                aria-label={
                                  isColorSelected
                                    ? `Remove ${option.label.toLowerCase()} flag`
                                    : `Flag question ${option.label.toLowerCase()}`
                                }
                                aria-pressed={isColorSelected}
                                className={`edit-flag-circle flag-color-circle-${option.value} ${
                                  isColorSelected ? 'edit-flag-circle-selected' : ''
                                }`.trim()}
                              />
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => onSetQuestionFlag(undefined)}
                            disabled={!isEditing || !questionFlag || questionFlag === 'gray'}
                            tabIndex={isEditing && Boolean(questionFlag) && questionFlag !== 'gray' ? 0 : -1}
                            data-tooltip="Remove flag"
                            aria-label="Remove flag"
                            className="edit-flag-clear-circle"
                          >
                            <CloseIcon className="h-2.5 w-2.5" strokeWidth={2.75} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Question title morphing into editable question box with integrated border label */}
                <div className="question-morph-section">
                  <div
                    style={
                      activeCustomQuestionHeight !== null
                        ? { minHeight: `${activeCustomQuestionHeight}px` }
                        : undefined
                    }
                    className={`question-title-morph ${
                      isEditing ? 'question-title-morph-editing' : ''
                    }`}
                  >
                    <span
                      className={`question-border-label ${
                        isEditing ? 'question-border-label-visible' : ''
                      }`}
                      aria-hidden={!isEditing}
                    >
                      Question
                    </span>

                    {isEditing ? (
                      <>
                        <textarea
                          name="edit-question-text"
                          lang="sk"
                          spellCheck={false}
                          value={questionValue}
                          onChange={(event) => onChangeQuestionText(event.target.value)}
                          aria-label="Question"
                          rows={1}
                          className="question-title-textarea"
                        />
                        {editDiff.isQuestionTextEdited && (
                          <span
                            className="edit-element-icon edit-element-icon-field"
                            data-tooltip="Edited question text"
                            aria-label="Question text was edited"
                          >
                            <ModifiedIcon className="h-3 w-3" />
                          </span>
                        )}
                        <FieldResizeHandle
                          ariaLabel="Resize question field"
                          onResize={handleResizeQuestionField}
                          onReset={() => handleResizeQuestionField(null)}
                        />
                      </>
                    ) : (
                      <h2 lang="sk" data-ask-target="question" className="question-title-heading">{questionValue}</h2>
                    )}
                  </div>
                </div>

                {/* Options list morphing into editable answer rows */}
                <QuestionOptionList
                  questionKey={`${currentSubject}:${currentQuestion.id}`}
                  options={displayedOptions}
                  allOptions={orderedOptions}
                  selectedLabels={selectedLabels}
                  isEvaluated={isEvaluated}
                  onToggleOption={onToggleOption}
                  isEditing={isEditing}
                  editingOptions={editingQuestion?.options ?? null}
                  editDiff={editDiff}
                  onToggleOptionCorrect={onToggleOptionCorrect}
                  onChangeOptionText={onChangeOptionText}
                  customOptionHeights={activeCustomOptionHeights}
                  onResizeOptionField={handleResizeOptionField}
                />

                <div
                  className={`edit-error-drawer shrink-0 ${
                    editError ? 'edit-error-drawer-open' : ''
                  }`.trim()}
                  aria-hidden={!editError}
                >
                  <div className="edit-error-drawer-inner">
                    {lastEditError && (
                      <p
                        role={editError ? 'alert' : undefined}
                        className="edit-error-banner mt-4 rounded-lg border border-rose-500/40 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700"
                      >
                        {lastEditError}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {copyPulseKey > 0 && !isEditing && (
                <div
                  key={`ghost-${copyPulseKey}`}
                  className="copy-ghost-layer pointer-events-none absolute inset-0 flex flex-col select-none overflow-hidden"
                  aria-hidden="true"
                >
                  <div className="question-morph-section">
                    <div className="question-title-morph">
                      <div lang="sk" className="question-title-heading">{currentQuestion.question}</div>
                    </div>
                  </div>

                  <QuestionOptionList
                    options={displayedOptions}
                    allOptions={orderedOptions}
                    selectedLabels={selectedLabels}
                    isEvaluated={isEvaluated}
                    isGhost
                  />
                </div>
              )}
            </>
          )}
        </div>

        <div
          className={`scroll-window-corners scroll-window-corners-card ${
            isEditing && isEditScrolled ? 'scroll-window-corners-top' : ''
          }`.trim()}
          aria-hidden="true"
        />
      </div>

        {!emptyState && (
          <div data-ask-ignore="true" className="contents">
          <QuestionNavigation
            isEditing={isEditing}
            onResetCorrection={onResetCorrection}
            onCancelCorrection={onCancelCorrection}
            onSaveCorrection={onSaveCorrection}
            onPrev={onPrev}
            isPrevDisabled={isPrevDisabled}
            onNext={onNext}
            isNextDisabled={isNextDisabled}
            isEvaluated={isEvaluated}
            onCheckAnswer={onCheckAnswer}
            onTryAgain={onTryAgain}
          />
          </div>
        )}
      </div>
    </>
  );

  if (contentOnly) {
    return cardInner;
  }

  return (
    <div
      className={`question-card question-card-practice relative flex h-[calc(100dvh-9.5rem)] min-h-0 min-w-0 flex-col rounded-xl sm:h-[calc(100dvh-8.75rem)] lg:h-auto lg:flex-1 ${
        isEditing ? 'question-card-editing' : ''
      } ${shutterClass}`}
    >
      {cardInner}
    </div>
  );
});
