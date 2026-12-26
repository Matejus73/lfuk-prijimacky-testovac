import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import type { Option, QuestionEditDiff } from '../../types.ts';
import { usePresence } from '../../utils/useAnimationHelpers.ts';
import { CheckIcon, CloseIcon, ModifiedIcon } from '../common/Icons.tsx';
import { FieldResizeHandle } from './FieldResizeHandle.tsx';

interface QuestionOptionListProps {
  questionKey?: string;
  options: Option[];
  allOptions: Option[];
  selectedLabels: string[];
  isEvaluated: boolean;
  onToggleOption?: (label: string) => void;
  isEditing?: boolean;
  editingOptions?: Option[] | null;
  editDiff?: QuestionEditDiff;
  onToggleOptionCorrect?: (index: number, isCorrect: boolean) => void;
  onChangeOptionText?: (index: number, text: string) => void;
  customOptionHeights?: Record<string, number>;
  onResizeOptionField?: (label: string, nextHeight: number | null) => void;
  isGhost?: boolean;
}

export const QuestionOptionList = memo(function QuestionOptionList({
  questionKey,
  options,
  allOptions,
  selectedLabels,
  isEvaluated,
  onToggleOption,
  isEditing = false,
  editingOptions = null,
  editDiff,
  onToggleOptionCorrect,
  onChangeOptionText,
  customOptionHeights,
  onResizeOptionField,
  isGhost = false,
}: QuestionOptionListProps) {
  const baseId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);
  const measureRafRef = useRef<number | null>(null);
  const { shouldRender: shouldRenderEditControls } = usePresence(isEditing && !isGhost, 290);
  const [isListScrollable, setIsListScrollable] = useState(false);
  const [isListScrolled, setIsListScrolled] = useState(false);
  const [listScrollbarWidth, setListScrollbarWidth] = useState(0);

  const visibleLabels = useMemo(
    () => new Set(options.map((option) => option.label)),
    [options],
  );
  const displayLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    options.forEach((option, index) => {
      map.set(option.label, String.fromCharCode(97 + index));
    });
    return map;
  }, [options]);
  const sourceOptions = isEditing && editingOptions ? editingOptions : allOptions;

  const updateScrollState = useCallback(() => {
    const el = listRef.current;
    if (!el || isEditing || isGhost) {
      setIsListScrollable(false);
      setIsListScrolled(false);
      setListScrollbarWidth(0);
      return;
    }
    const nextScrollable = el.scrollHeight > el.clientHeight + 1;
    const nextScrolled = el.scrollTop > 1;
    const nextScrollbarWidth = Math.max(0, el.offsetWidth - el.clientWidth);
    setIsListScrollable((prev) => (prev !== nextScrollable ? nextScrollable : prev));
    setIsListScrolled((prev) => (prev !== nextScrolled ? nextScrolled : prev));
    setListScrollbarWidth((prev) => (prev !== nextScrollbarWidth ? nextScrollbarWidth : prev));
  }, [isEditing, isGhost]);

  const scheduleMeasure = useCallback(() => {
    if (measureRafRef.current !== null) return;
    measureRafRef.current = window.requestAnimationFrame(() => {
      measureRafRef.current = null;
      updateScrollState();
    });
  }, [updateScrollState]);

  const prevQuestionKeyRef = useRef(questionKey);

  // Keep a single ResizeObserver across question switches instead of recreating per question
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el || isEditing || isGhost) {
      setIsListScrollable(false);
      setIsListScrolled(false);
      setListScrollbarWidth(0);
      return;
    }

    scheduleMeasure();
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [isEditing, isGhost, scheduleMeasure]);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el || isEditing || isGhost) return;

    if (prevQuestionKeyRef.current !== questionKey) {
      prevQuestionKeyRef.current = questionKey;
      el.scrollTop = 0;
    }

    scheduleMeasure();
  }, [isEditing, isGhost, options.length, questionKey, scheduleMeasure]);

  useEffect(
    () => () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
      if (measureRafRef.current !== null) {
        window.cancelAnimationFrame(measureRafRef.current);
      }
    },
    [],
  );

  const handleListScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = listRef.current;
      if (!el) return;
      const nextScrolled = el.scrollTop > 1;
      const nextScrollable = el.scrollHeight > el.clientHeight + 1;
      setIsListScrolled((prev) => (prev !== nextScrolled ? nextScrolled : prev));
      setIsListScrollable((prev) => (prev !== nextScrollable ? nextScrollable : prev));
    });
  }, []);

  const listContent = (
    <div
      ref={isGhost ? undefined : listRef}
      onScroll={!isEditing && !isGhost ? handleListScroll : undefined}
      className={`question-option-list ${
        isEditing
          ? 'question-option-list-editing'
          : `min-h-0 flex-1 question-option-list-scroll ${
              isGhost
                ? 'overflow-hidden'
                : `overflow-y-auto ${
                    isListScrollable ? 'question-option-list-scroll-scrollable' : ''
                  }`
            }`
      }`}
    >
      {sourceOptions.map((option, optionIndex) => {
        const isVisibleInNormal = visibleLabels.has(option.label);
        const isRowHidden = !isEditing && !isVisibleInNormal;
        const isChecked = selectedLabels.includes(option.label);
        const displayLabel = isEditing
          ? option.label
          : (displayLabelMap.get(option.label) ?? option.label);
        const optionEditDiff = isEditing ? editDiff?.editedOptions[option.label] : undefined;
        const optionTextId = !isEditing && !isGhost ? `${baseId}-opt-${option.label}` : undefined;

        let optionStateClass = 'question-option-interactive';
        let labelToneClass = 'text-gray-700';

        if (!isEditing) {
          if (isEvaluated) {
            if (option.is_correct) {
              optionStateClass = 'question-option-correct';
              labelToneClass = 'text-emerald-800';
            } else if (isChecked && !option.is_correct) {
              optionStateClass = 'question-option-incorrect';
              labelToneClass = 'text-rose-700';
            }
          } else if (isChecked) {
            optionStateClass = 'question-option-selected';
            labelToneClass = 'text-blue-600';
          }
        }

        return (
          <div
            key={option.label}
            className={`question-option-drawer ${
              isRowHidden ? 'question-option-drawer-hidden' : ''
            }`}
            inert={isRowHidden || isGhost}
            aria-hidden={isRowHidden || isGhost}
          >
            <div className="question-option-drawer-inner">
              <div
                data-ask-target={!isEditing && !isGhost ? `option:${option.label}` : undefined}
                onClick={
                  isGhost
                    ? undefined
                    : () => {
                        if (!isEditing && !isEvaluated) {
                          onToggleOption?.(option.label);
                        }
                      }
                }
                className={`question-option-morph ${
                  isEditing
                    ? 'question-option-morph-editing'
                    : `question-option select-none ${
                        isGhost ? '' : 'cursor-pointer'
                      } ${optionStateClass}`
                }`}
              >
                {/* Indicator morphing from normal checkbox to edit ✓ / × mark */}
                <div className="option-indicator-wrap">
                  <div className="option-indicator-morph">
                    <div
                      className={`option-indicator-track ${
                        isEditing ? 'option-indicator-track-editing' : ''
                      }`}
                    >
                      <span className="option-indicator-slot" inert={isEditing || isGhost}>
                        <input
                          type="checkbox"
                          name={`${isGhost ? 'ghost' : 'question'}-option-${option.label}`}
                          aria-label={optionTextId ? undefined : `Answer ${displayLabel}`}
                          aria-labelledby={optionTextId}
                          disabled={!isGhost && (isEvaluated || isEditing)}
                          checked={isChecked}
                          readOnly={isGhost}
                          onChange={
                            isGhost ? undefined : () => onToggleOption?.(option.label)
                          }
                          onClick={
                            isGhost ? undefined : (event) => event.stopPropagation()
                          }
                          tabIndex={isEditing || isGhost ? -1 : 0}
                          className={`circle-checkbox ${isGhost ? '' : 'cursor-pointer'}`}
                        />
                      </span>

                      {shouldRenderEditControls && (
                        <label
                          className="option-indicator-slot cursor-pointer"
                          data-tooltip={
                            option.is_correct ? 'Correct (toggle)' : 'Incorrect (toggle)'
                          }
                          inert={!isEditing}
                          onClick={(event) => event.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            name={`edit-option-correct-${option.label}`}
                            checked={option.is_correct}
                            disabled={!isEditing}
                            tabIndex={isEditing ? 0 : -1}
                            onChange={(event) =>
                              onToggleOptionCorrect?.(optionIndex, event.target.checked)
                            }
                            aria-label={`Mark answer ${option.label} as correct`}
                            className="edit-answer-checkbox"
                          />
                          <span className="edit-answer-mark" aria-hidden="true">
                            <span
                              className={`edit-answer-mark-track ${
                                option.is_correct ? 'edit-answer-mark-track-correct' : ''
                              }`}
                            >
                              <span className="edit-answer-mark-slot">
                                <CloseIcon />
                              </span>
                              <span className="edit-answer-mark-slot">
                                <CheckIcon />
                              </span>
                            </span>
                          </span>
                        </label>
                      )}
                    </div>
                  </div>

                  {isEditing && optionEditDiff?.isCorrectEdited && (
                    <span
                      className="edit-mark-badge"
                      data-tooltip="Correctness edited"
                      aria-label={`Answer ${option.label.toUpperCase()} correctness was edited`}
                    >
                      <ModifiedIcon className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>

                {/* Option letter label */}
                <span
                  className={`option-label-morph shrink-0 font-semibold uppercase ${
                    isEditing ? '' : labelToneClass
                  }`}
                >
                  {displayLabel})
                </span>

                {/* Option text morphing into textarea */}
                <div
                  onClick={
                    isEditing
                      ? (event) => {
                          const target = event.target as HTMLElement;
                          if (
                            target.tagName !== 'TEXTAREA' &&
                            !target.closest('.edit-field-resize-handle')
                          ) {
                            event.currentTarget.querySelector('textarea')?.focus();
                          }
                        }
                      : undefined
                  }
                  style={
                    isEditing && customOptionHeights?.[option.label] != null
                      ? { minHeight: `${customOptionHeights[option.label]}px` }
                      : undefined
                  }
                  className={`option-text-morph ${
                    isEditing ? 'option-text-morph-editing' : ''
                  }`}
                >
                  {isEditing ? (
                    <>
                      <textarea
                        name={`edit-option-text-${option.label}`}
                        lang="sk"
                        spellCheck={false}
                        value={option.text}
                        onChange={(event) =>
                          onChangeOptionText?.(optionIndex, event.target.value)
                        }
                        aria-label={`Answer ${option.label} text`}
                        rows={1}
                        className="option-text-textarea"
                      />
                      {optionEditDiff?.isTextEdited && (
                        <span
                          className="edit-element-icon edit-element-icon-field"
                          data-tooltip="Option text edited"
                          aria-label={`Answer ${option.label.toUpperCase()} text was edited`}
                        >
                          <ModifiedIcon className="h-3 w-3" />
                        </span>
                      )}
                      {onResizeOptionField && (
                        <FieldResizeHandle
                          ariaLabel={`Resize answer ${option.label} field`}
                          onResize={(nextHeight) => onResizeOptionField(option.label, nextHeight)}
                          onReset={() => onResizeOptionField(option.label, null)}
                        />
                      )}
                    </>
                  ) : (
                    <span
                      id={optionTextId}
                      lang="sk"
                      className="question-option-text block min-w-0 leading-snug text-gray-800"
                    >
                      {option.text}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  if (isGhost) {
    return listContent;
  }

  return (
    <div
      style={
        (!isEditing && listScrollbarWidth > 0
          ? { '--card-scrollbar-w': `${listScrollbarWidth}px` }
          : undefined) as CSSProperties | undefined
      }
      className={
        isEditing
          ? 'relative flex shrink-0 flex-col'
          : 'relative flex min-h-0 flex-1 flex-col'
      }
    >
      {listContent}
      <div
        className={`scroll-window-corners scroll-window-corners-card ${
          !isEditing && isListScrolled ? 'scroll-window-corners-top' : ''
        } ${
          !isEditing && isListScrollable ? 'scroll-window-corners-card-scrollable' : ''
        }`.trim()}
        aria-hidden="true"
      />
    </div>
  );
});
