import { memo, useEffect, useId, useRef, useState } from 'react';
import handIpadBackUrl from '../../assets/collage/hand-ipad-back.webp';
import handIpadThumbUrl from '../../assets/collage/hand-ipad-thumb.webp';
import {
  getLastClientPoint,
  subscribePointerTracker,
} from '../../utils/pointerTracker.ts';
import {
  DEBUG_SETTINGS_APPLIED_EVENT,
  getAppliedThumbFollowSettings,
  type DebugSettingsAppliedDetail,
  type ThumbFollowSettings,
} from '../../utils/debugSettingsCore.ts';
import {
  IPAD_THUMB_ANCHOR_RIG_X,
  IPAD_THUMB_ANCHOR_RIG_Y,
  THUMB_FOLLOW_SMOOTHING,
  clampThumbAngleToLimits,
  createThumbFollowState,
  stepThumbFollowState,
} from '../../utils/thumbFollow.ts';
import { BookmarkRibbonIcon, CheckIcon } from '../common/Icons.tsx';
import { CollagePhoto } from './CollagePhoto.tsx';

type IpadSubjectKey = 'bio' | 'chem';

interface IpadQuestionScene {
  tabLabel: string;
  count: number;
  accuracy: number;
  question: string;
  history: Array<{ number: string; ok: boolean; active?: boolean }>;
  options: ReadonlyArray<{ key: string; text: string; correct: boolean }>;
}

const IPAD_SCENES: Record<IpadSubjectKey, IpadQuestionScene> = {
  bio: {
    tabLabel: 'Biológia',
    count: 142,
    accuracy: 84,
    question: 'Ktorá organela eukaryotickej bunky obsahuje vlastnú cirkulárnu DNA?',
    history: [
      { number: '#141', ok: true },
      { number: '#142', ok: true, active: true },
      { number: '#143', ok: false },
      { number: '#144', ok: true },
    ],
    options: [
      { key: 'A', text: 'Mitochondria', correct: true },
      { key: 'B', text: 'Golgiho aparát', correct: false },
      { key: 'C', text: 'Lyzozóm', correct: false },
      { key: 'D', text: 'Peroxizóm', correct: false },
    ],
  },
  chem: {
    tabLabel: 'Chémia',
    count: 89,
    accuracy: 79,
    question: 'Ktoré tvrdenia platia pre peptidovú väzbu v bielkovinách?',
    history: [
      { number: '#87', ok: false },
      { number: '#88', ok: true },
      { number: '#89', ok: true, active: true },
      { number: '#90', ok: true },
    ],
    options: [
      { key: 'A', text: 'Je amidová kovalentná väzba', correct: true },
      { key: 'B', text: 'Štiepi sa hydrolyticky peptidázami', correct: true },
      { key: 'C', text: 'Patrí medzi slabé vodíkové väzby', correct: false },
      { key: 'D', text: 'Určuje primárnu štruktúru proteínov', correct: true },
    ],
  },
};

interface AppIpadShowcaseProps {
  interactive?: boolean;
  showHand?: boolean;
}

export const AppIpadShowcase = memo(function AppIpadShowcase({
  interactive = false,
  showHand = true,
}: AppIpadShowcaseProps) {
  const instanceId = useId();
  const rigRef = useRef<HTMLDivElement | null>(null);
  const thumbPivotRef = useRef<HTMLDivElement | null>(null);
  const thumbLimitsRef = useRef<ThumbFollowSettings>(getAppliedThumbFollowSettings());
  const [subject, setSubject] = useState<IpadSubjectKey>('bio');
  const [selectedOptions, setSelectedOptions] = useState<string[]>(['A']);
  const [bookmarked, setBookmarked] = useState(true);

  useEffect(() => {
    if (!showHand) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    thumbLimitsRef.current = getAppliedThumbFollowSettings();

    const followState = createThumbFollowState();
    let currentAngle = 0;
    let targetAngle = 0;
    let rafId = 0;
    let pointerRafId = 0;
    let lastTime = 0;
    let cachedRect: DOMRect | null = null;
    let lastPointer: { x: number; y: number } | null = getLastClientPoint();
    let isRigVisible = typeof IntersectionObserver === 'undefined';

    const setWillChange = (active: boolean) => {
      const el = thumbPivotRef.current;
      if (!el) return;
      el.style.willChange = active ? 'transform' : '';
    };

    const applyTransform = (angle: number) => {
      const el = thumbPivotRef.current;
      if (!el) return;
      el.style.transform = Math.abs(angle) < 0.01 ? '' : `rotate(${angle.toFixed(3)}deg)`;
    };

    const tick = (now: number) => {
      const dt = lastTime ? Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000)) : 0.016;
      lastTime = now;

      let diff = targetAngle - currentAngle;
      const limits = thumbLimitsRef.current;
      if (limits.topMaxAngle === 180 && limits.bottomMaxAngle === 180 && Math.abs(diff) > 180) {
        diff = ((diff + 540) % 360) - 180;
      }

      if (Math.abs(diff) < 0.02) {
        currentAngle = targetAngle;
        applyTransform(currentAngle);
        setWillChange(false);
        rafId = 0;
        lastTime = 0;
        return;
      }

      const blend = 1 - Math.exp(-THUMB_FOLLOW_SMOOTHING * dt);
      currentAngle += diff * blend;
      if (limits.topMaxAngle === 180 && limits.bottomMaxAngle === 180) {
        if (currentAngle > 180) currentAngle -= 360;
        else if (currentAngle < -180) currentAngle += 360;
      }
      applyTransform(currentAngle);
      rafId = window.requestAnimationFrame(tick);
    };

    const scheduleTick = () => {
      if (rafId !== 0) return;
      lastTime = 0;
      setWillChange(true);
      rafId = window.requestAnimationFrame(tick);
    };

    const invalidateRect = () => {
      cachedRect = null;
    };

    const updateTargetFromPointer = (clientX: number, clientY: number) => {
      if (!isRigVisible) return false;
      const rig = rigRef.current;
      if (!rig) return false;

      if (!cachedRect) {
        cachedRect = rig.getBoundingClientRect();
      }
      const rect = cachedRect;
      if (rect.width <= 0 || rect.height <= 0) return false;

      const anchorX = rect.left + rect.width * IPAD_THUMB_ANCHOR_RIG_X;
      const anchorY = rect.top + rect.height * IPAD_THUMB_ANCHOR_RIG_Y;
      const nextAngle = stepThumbFollowState(
        followState,
        clientX - anchorX,
        clientY - anchorY,
        thumbLimitsRef.current,
      );
      if (nextAngle === null) return false;

      targetAngle = nextAngle;
      return true;
    };

    const schedulePointerMeasure = () => {
      if (pointerRafId !== 0 || !isRigVisible || !lastPointer) return;
      pointerRafId = window.requestAnimationFrame(() => {
        pointerRafId = 0;
        if (lastPointer && updateTargetFromPointer(lastPointer.x, lastPointer.y)) {
          scheduleTick();
        }
      });
    };

    const handleDebugApplied = (event: Event) => {
      const detail = (event as CustomEvent<DebugSettingsAppliedDetail>).detail;
      if (!detail?.thumbFollow) return;
      thumbLimitsRef.current = detail.thumbFollow;
      if (lastPointer && updateTargetFromPointer(lastPointer.x, lastPointer.y)) {
        scheduleTick();
        return;
      }
      targetAngle = clampThumbAngleToLimits(targetAngle, detail.thumbFollow);
      scheduleTick();
    };

    const unsubscribePointer = subscribePointerTracker({
      onUpdate: (point) => {
        lastPointer = point;
        schedulePointerMeasure();
      },
      onLeave: () => {
        lastPointer = null;
        followState.prevRawDeg = null;
        followState.cursorDeg = 0;
        followState.targetAngle = 0;
        targetAngle = 0;
        scheduleTick();
      },
    });

    const rigEl = rigRef.current;
    const thumbEl = thumbPivotRef.current;
    const visibilityObserver =
      rigEl && typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              isRigVisible = entry.isIntersecting;
              invalidateRect();
              if (isRigVisible && lastPointer) {
                schedulePointerMeasure();
              }
            },
            { rootMargin: '160px 0px' },
          )
        : null;
    if (visibilityObserver && rigEl) {
      visibilityObserver.observe(rigEl);
    }

    if (isRigVisible && lastPointer) {
      schedulePointerMeasure();
    }

    window.addEventListener('resize', invalidateRect, { passive: true });
    window.addEventListener('scroll', invalidateRect, { capture: true, passive: true });
    window.addEventListener(DEBUG_SETTINGS_APPLIED_EVENT, handleDebugApplied);

    return () => {
      visibilityObserver?.disconnect();
      unsubscribePointer();
      window.removeEventListener('resize', invalidateRect);
      window.removeEventListener('scroll', invalidateRect, true);
      window.removeEventListener(DEBUG_SETTINGS_APPLIED_EVENT, handleDebugApplied);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      if (pointerRafId !== 0) {
        window.cancelAnimationFrame(pointerRafId);
      }
      if (thumbEl) {
        thumbEl.style.transform = '';
        thumbEl.style.willChange = '';
      }
    };
  }, [showHand]);

  const scene = interactive ? IPAD_SCENES[subject] : IPAD_SCENES.bio;
  const isMultiCorrect = scene.options.filter((opt) => opt.correct).length > 1;
  const tabPanelId = `${instanceId}-panel`;

  const handleSubjectSwitch = (nextSubject: IpadSubjectKey) => {
    if (!interactive) return;
    setSubject(nextSubject);
    setSelectedOptions(['A']);
  };

  const handleToggleOption = (key: string) => {
    if (!interactive) return;
    if (isMultiCorrect) {
      setSelectedOptions((prev) =>
        prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
      );
    } else {
      setSelectedOptions([key]);
    }
  };

  const renderIpadFrame = (standalone: boolean) => (
    <div
      role="region"
      className={`home-ipad-frame ${standalone ? 'home-ipad-frame-standalone' : ''}`.trim()}
      aria-label="Ukážka aplikácie SITO na modernom iPade Pro"
    >
      {/* Subtle physical hardware buttons & landscape TrueDepth camera */}
      <span className="home-ipad-btn-vol-up" aria-hidden="true" />
      <span className="home-ipad-btn-vol-down" aria-hidden="true" />
      <span className="home-ipad-btn-power" aria-hidden="true" />

      <div className="home-ipad-camera" aria-hidden="true">
        <span className="home-ipad-camera-sensor" />
        <span className="home-ipad-camera-lens" />
      </div>

      <div className="home-ipad-screen">
        {/* Subtle iPadOS Status Bar */}
        <div className="home-ipad-statusbar" aria-hidden="true">
          <div className="home-ipad-status-left">
            <span>09:41</span>
            <span className="home-ipad-status-muted">Po 7. dec</span>
          </div>
          <div className="home-ipad-status-right">
            <svg className="home-ipad-wifi-icon" viewBox="0 0 16 12" fill="currentColor">
              <path d="M8 9.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm-3.2-2a4.6 4.6 0 0 1 6.4 0 .65.65 0 0 0 .92-.92 5.9 5.9 0 0 0-8.24 0 .65.65 0 0 0 .92.92Zm-2.6-2.6a8.3 8.3 0 0 1 11.6 0 .65.65 0 1 0 .92-.92 9.6 9.6 0 0 0-13.44 0 .65.65 0 0 0 .92.92Z" />
            </svg>
            <span className="home-ipad-battery">
              <span className="home-ipad-battery-pct">94 %</span>
              <span className="home-ipad-battery-shell">
                <span className="home-ipad-battery-fill" />
              </span>
            </span>
          </div>
        </div>

        {/* App topbar */}
        <div className="home-ipad-topbar">
          <div className="home-ipad-brand">
            <span className="home-ipad-logo font-sito">SITO</span>
            <span className="home-ipad-school">LF UK</span>
          </div>
        </div>

        {/* App workspace body */}
        <div className="home-ipad-workspace">
          <div className="home-ipad-main">
            {/* Subject tabs */}
            {interactive ? (
              <div
                className="home-ipad-tabs"
                role="tablist"
                aria-label="Predmety"
                onKeyDown={(event) => {
                  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                    event.preventDefault();
                    const nextKey: IpadSubjectKey = subject === 'bio' ? 'chem' : 'bio';
                    handleSubjectSwitch(nextKey);
                    const nextTab = document.getElementById(`${instanceId}-tab-${nextKey}`);
                    nextTab?.focus();
                  }
                }}
              >
                {(['bio', 'chem'] as const).map((subjKey) => {
                  const tabData = IPAD_SCENES[subjKey];
                  const isActive = subject === subjKey;
                  return (
                    <button
                      key={subjKey}
                      id={`${instanceId}-tab-${subjKey}`}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-controls={tabPanelId}
                      tabIndex={isActive ? 0 : -1}
                      onClick={() => handleSubjectSwitch(subjKey)}
                      className={`home-ipad-tab cursor-pointer ${
                        isActive ? 'home-ipad-tab-active' : ''
                      }`.trim()}
                    >
                      <span>{tabData.tabLabel}</span>
                      <span className="home-ipad-tab-count">{tabData.count}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="home-ipad-tabs" aria-hidden="true">
                <div className="home-ipad-tab home-ipad-tab-active">
                  <span>Biológia</span>
                  <span className="home-ipad-tab-count">142</span>
                </div>
                <div className="home-ipad-tab">
                  <span>Chémia</span>
                  <span className="home-ipad-tab-count">89</span>
                </div>
              </div>
            )}

            {/* Question card */}
            <div
              className="home-ipad-card"
              id={interactive ? tabPanelId : undefined}
              role={interactive ? 'tabpanel' : undefined}
              aria-labelledby={interactive ? `${instanceId}-tab-${subject}` : undefined}
            >
              <div className="home-ipad-card-head">
                <div className="home-ipad-accuracy">
                  <span className="home-ipad-accuracy-label">Úspešnosť</span>
                  <div className="home-ipad-accuracy-track">
                    <div
                      className="home-ipad-accuracy-fill"
                      style={{ width: `${scene.accuracy}%` }}
                    />
                  </div>
                  <span className="home-ipad-accuracy-val">{scene.accuracy} %</span>
                </div>

                {interactive ? (
                  <button
                    type="button"
                    aria-pressed={bookmarked}
                    onClick={() => setBookmarked((prev) => !prev)}
                    className="home-ipad-bookmark cursor-pointer"
                    aria-label={bookmarked ? 'Odstrániť záložku' : 'Pridať záložku'}
                  >
                    <BookmarkRibbonIcon
                      className="home-ipad-bookmark-icon"
                      hollow={!bookmarked}
                    />
                  </button>
                ) : (
                  <span className="home-ipad-bookmark" aria-hidden="true">
                    <BookmarkRibbonIcon className="home-ipad-bookmark-icon" />
                  </span>
                )}
              </div>

              <p className="home-ipad-question">{scene.question}</p>

              <div className="home-ipad-options">
                {scene.options.map((option) => {
                  const isSelected = selectedOptions.includes(option.key);
                  const stateClass = isSelected
                    ? option.correct
                      ? 'home-ipad-option-correct'
                      : 'home-ipad-option-wrong'
                    : '';
                  if (!interactive) {
                    return (
                      <div
                        key={option.key}
                        className={`home-ipad-option ${stateClass}`.trim()}
                      >
                        <span className="home-ipad-option-key">{option.key}</span>
                        <span className="home-ipad-option-text">{option.text}</span>
                        {isSelected && option.correct && (
                          <CheckIcon className="home-ipad-option-check" strokeWidth={2.75} />
                        )}
                      </div>
                    );
                  }
                  return (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleToggleOption(option.key)}
                      className={`home-ipad-option cursor-pointer ${stateClass}`.trim()}
                    >
                      <span className="home-ipad-option-key">{option.key}</span>
                      <span className="home-ipad-option-text">{option.text}</span>
                      {isSelected && (
                        <span className="sr-only">
                          {option.correct ? ' — správna odpoveď' : ' — nesprávna odpoveď'}
                        </span>
                      )}
                      {isSelected && option.correct && (
                        <CheckIcon className="home-ipad-option-check" strokeWidth={2.75} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right sidebar: História */}
          <div className="home-ipad-side" aria-hidden={!interactive}>
            <div className="home-ipad-side-card home-ipad-history-card">
              <div className="home-ipad-side-title">História</div>
              <div className="home-ipad-history-list">
                {scene.history.map((item) => (
                  <div
                    key={item.number}
                    className={`home-ipad-history-row ${
                      item.active ? 'home-ipad-history-row-active' : ''
                    }`.trim()}
                  >
                    <span>{item.number}</span>
                    <span
                      className={`home-ipad-dot ${
                        item.ok ? 'home-ipad-dot-ok' : 'home-ipad-dot-err'
                      }`}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="home-ipad-homebar" aria-hidden="true" />
      </div>
    </div>
  );

  if (!showHand) {
    return (
      <div className="home-app-stage home-app-stage-standalone">
        {renderIpadFrame(true)}
      </div>
    );
  }

  return (
    <div className="home-app-stage">
      <div className="home-app-rig" ref={rigRef}>
        {/* Layer 1: Left forearm + palm behind the iPad */}
        <CollagePhoto
          targetId="ipadHand"
          src={handIpadBackUrl}
          alt=""
          className="home-app-hand-layer home-app-hand-back"
          ariaHidden
          draggable={false}
        />

        {/* Layer 2: Modern Landscape iPad Pro displaying live SITO workspace */}
        {renderIpadFrame(false)}

        {/* Layer 3: Separate thumb cutout pivoting smoothly toward cursor around fixed anchor */}
        <div ref={thumbPivotRef} className="home-app-hand-layer home-app-hand-thumb">
          <CollagePhoto
            targetId="ipadHand"
            src={handIpadThumbUrl}
            alt="Ruka držiaca iPad s otvorenou aplikáciou SITO"
            className="home-app-hand-thumb-photo"
            draggable={false}
          />
        </div>
      </div>
    </div>
  );
});
