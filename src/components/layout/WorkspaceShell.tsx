import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { EdgeLight } from '../common/EdgeLight.tsx';
import { ChevronDownIcon } from '../common/Icons.tsx';

export type WorkspaceSection =
  | 'practice'
  | 'revision'
  | 'test-setup'
  | 'test-active'
  | 'test-review';

export interface WorkspaceShellHosts {
  headerTabs: HTMLDivElement | null;
  headerControls: HTMLDivElement | null;
  cardShell: HTMLDivElement | null;
  cardFrame: HTMLDivElement | null;
  cardBackdrop: HTMLDivElement | null;
  card: HTMLDivElement | null;
  statsTop: HTMLDivElement | null;
  statsDetails: HTMLDivElement | null;
  sideBody: HTMLDivElement | null;
}

const SECTION_ORDER: Record<WorkspaceSection, number> = {
  practice: 0,
  revision: 1,
  'test-setup': 2,
  'test-active': 3,
  'test-review': 4,
};

const isPracticeOrRevision = (section: WorkspaceSection): boolean =>
  section === 'practice' || section === 'revision';

export const KeepAliveLayer = memo(
  function KeepAliveLayer({ children }: { isActive: boolean; children: ReactNode }) {
    return <>{children}</>;
  },
  (prev, next) => !prev.isActive && !next.isActive,
);

interface WorkspaceShellProps {
  sectionKey: WorkspaceSection;
  hasHeaderControls: boolean;
  stageRef: RefObject<HTMLDivElement | null>;
  cardClassName?: string;
  isStatsCollapsed: boolean;
  onToggleStatsCollapsed: () => void;
  headerTabs?: ReactNode;
  headerControls?: ReactNode;
  cardContent?: ReactNode;
  statsTop?: ReactNode;
  statsDetails?: ReactNode;
  sideBody?: ReactNode;
  rightPanelTabs?: ReactNode;
  rightPanelTab?: 'history' | 'books';
  rightPanelBooks?: ReactNode;
  isRightExpanded?: boolean;
  renderPortals?: (hosts: WorkspaceShellHosts) => ReactNode;
}

export const WorkspaceShell = memo(function WorkspaceShell({
  sectionKey,
  hasHeaderControls,
  stageRef,
  cardClassName = '',
  isStatsCollapsed,
  onToggleStatsCollapsed,
  headerTabs = null,
  headerControls = null,
  cardContent = null,
  statsTop = null,
  statsDetails = null,
  sideBody = null,
  rightPanelTabs = null,
  rightPanelTab = 'history',
  rightPanelBooks = null,
  isRightExpanded = false,
  renderPortals,
}: WorkspaceShellProps) {
  const testHeaderTabsRef = useRef<HTMLDivElement>(null);
  const testHeaderControlsRef = useRef<HTMLDivElement>(null);
  const cardShellRef = useRef<HTMLDivElement>(null);
  const cardFrameRef = useRef<HTMLDivElement>(null);
  const cardBackdropRef = useRef<HTMLDivElement>(null);
  const testCardRef = useRef<HTMLDivElement>(null);
  const testStatsTopRef = useRef<HTMLDivElement>(null);
  const statsDrawerInnerRef = useRef<HTMLDivElement>(null);
  const statsDetailsSlotRef = useRef<HTMLDivElement>(null);
  const practiceStatsDetailsRef = useRef<HTMLDivElement>(null);
  const testStatsDetailsRef = useRef<HTMLDivElement>(null);
  const testSideBodyRef = useRef<HTMLDivElement>(null);

  const [hosts, setHosts] = useState<WorkspaceShellHosts | null>(null);
  const prevSectionRef = useRef<WorkspaceSection>(sectionKey);
  const motionTickRef = useRef(0);
  const lastOpenDrawerHeightRef = useRef(0);
  const drawerTransitionRafRef = useRef<number | null>(null);
  const drawerTransitionTimerRef = useRef<number | null>(null);
  const drawerTransitionEndRef = useRef<((event: TransitionEvent) => void) | null>(null);

  const isTestSection = !isPracticeOrRevision(sectionKey);
  const isPracticeActive = !isTestSection;
  const isTestControlsActive = isTestSection && hasHeaderControls;

  useLayoutEffect(() => {
    setHosts({
      headerTabs: testHeaderTabsRef.current,
      headerControls: testHeaderControlsRef.current,
      cardShell: cardShellRef.current,
      cardFrame: cardFrameRef.current,
      cardBackdrop: cardBackdropRef.current,
      card: testCardRef.current,
      statsTop: testStatsTopRef.current,
      statsDetails: testStatsDetailsRef.current,
      sideBody: testSideBodyRef.current,
    });
  }, []);

  // Track steady-state stats drawer content height while open so section switches can morph cleanly
  useEffect(() => {
    const detailsEl = statsDetailsSlotRef.current;
    if (!detailsEl || typeof ResizeObserver === 'undefined') return;

    const recordHeight = () => {
      if (
        !isStatsCollapsed &&
        drawerTransitionRafRef.current === null &&
        drawerTransitionTimerRef.current === null
      ) {
        const nextHeight = detailsEl.offsetHeight;
        if (nextHeight > 0) {
          lastOpenDrawerHeightRef.current = nextHeight;
        }
      }
    };

    recordHeight();
    const observer = new ResizeObserver(recordHeight);
    observer.observe(detailsEl);
    return () => {
      observer.disconnect();
    };
  }, [isStatsCollapsed]);

  // Orchestrate smooth stats-drawer height morph & intra-test directional section motion
  useLayoutEffect(() => {
    const prevSection = prevSectionRef.current;
    if (prevSection === sectionKey) return;
    prevSectionRef.current = sectionKey;

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const prevDrawerHeight = lastOpenDrawerHeightRef.current;
    const drawerInnerEl = statsDrawerInnerRef.current;
    const activeDetailsEl = isTestSection
      ? testStatsDetailsRef.current
      : practiceStatsDetailsRef.current;

    const clearPendingDrawerTransition = () => {
      if (drawerTransitionRafRef.current !== null) {
        window.cancelAnimationFrame(drawerTransitionRafRef.current);
        drawerTransitionRafRef.current = null;
      }
      if (drawerTransitionTimerRef.current !== null) {
        window.clearTimeout(drawerTransitionTimerRef.current);
        drawerTransitionTimerRef.current = null;
      }
      if (drawerInnerEl && drawerTransitionEndRef.current) {
        drawerInnerEl.removeEventListener('transitionend', drawerTransitionEndRef.current);
        drawerTransitionEndRef.current = null;
      }
    };

    // Smoothly morph stats-details-drawer height on the next frame to keep section switch paints fast
    if (drawerInnerEl && activeDetailsEl && !isStatsCollapsed && !prefersReducedMotion) {
      clearPendingDrawerTransition();
      drawerInnerEl.style.transition = '';
      drawerInnerEl.style.height = '';

      if (prevDrawerHeight > 0) {
        drawerInnerEl.style.transition = 'none';
        drawerInnerEl.style.height = `${prevDrawerHeight}px`;

        const cleanup = () => {
          clearPendingDrawerTransition();
          drawerInnerEl.style.transition = '';
          drawerInnerEl.style.height = '';
          const settledHeight = activeDetailsEl.offsetHeight;
          if (settledHeight > 0) {
            lastOpenDrawerHeightRef.current = settledHeight;
          }
        };

        const handleEnd = (event: TransitionEvent) => {
          if (event.target === drawerInnerEl && event.propertyName === 'height') {
            cleanup();
          }
        };
        drawerTransitionEndRef.current = handleEnd;
        drawerInnerEl.addEventListener('transitionend', handleEnd);

        drawerTransitionRafRef.current = window.requestAnimationFrame(() => {
          drawerTransitionRafRef.current = null;
          const nextHeight = activeDetailsEl.offsetHeight;
          if (nextHeight <= 0 || Math.abs(nextHeight - prevDrawerHeight) <= 2) {
            cleanup();
            return;
          }
          drawerInnerEl.style.transition = 'height var(--duration-morph) var(--ease-fluid)';
          drawerInnerEl.style.height = `${nextHeight}px`;
        });

        drawerTransitionTimerRef.current = window.setTimeout(cleanup, 360);
      }
    }

    if (prefersReducedMotion) {
      return;
    }

    // Practice <-> Revision keeps the exact same SubjectSelector/QuestionCard/QuestionHistory
    // mounted and uses their built-in in-place morphs.
    if (isPracticeOrRevision(prevSection) && isPracticeOrRevision(sectionKey)) {
      return;
    }

    const clearMotion = (el: HTMLElement | null) => {
      if (!el) return;
      el.removeAttribute('data-section-motion');
    };

    // Practice/Revision <-> Test uses the persistent dual-layer CSS cross-morph (zero unmount blink).
    // Clear any stale intra-test animation attributes so they never replay unexpectedly.
    if (isPracticeOrRevision(prevSection) !== isPracticeOrRevision(sectionKey)) {
      clearMotion(testHeaderTabsRef.current);
      clearMotion(testHeaderControlsRef.current);
      clearMotion(testStatsTopRef.current);
      clearMotion(testStatsDetailsRef.current);
      clearMotion(testSideBodyRef.current);
      const testCardEl = testCardRef.current;
      if (testCardEl) {
        for (const bodyEl of testCardEl.querySelectorAll<HTMLElement>('[data-card-morph-body]')) {
          clearMotion(bodyEl);
        }
        clearMotion(testCardEl.querySelector<HTMLElement>('.question-card-actions'));
      }
      return () => {
        clearPendingDrawerTransition();
        if (drawerInnerEl) {
          drawerInnerEl.style.transition = '';
          drawerInnerEl.style.height = '';
        }
      };
    }

    // Intra-test transitions (test-setup <-> test-active <-> test-review)
    const dir = SECTION_ORDER[sectionKey] >= SECTION_ORDER[prevSection] ? 'next' : 'prev';
    motionTickRef.current += 1;
    const suffix = motionTickRef.current % 2 === 1 ? 'a' : 'b';

    const applyMotion = (el: HTMLElement | null, token: string) => {
      if (!el) return;
      el.setAttribute('data-section-motion', token);
    };

    applyMotion(testHeaderTabsRef.current, `tab-${dir}-${suffix}`);
    if (hasHeaderControls) {
      applyMotion(testHeaderControlsRef.current, `ctrl-${dir}-${suffix}`);
    }
    applyMotion(testStatsTopRef.current, `bar-${dir}-${suffix}`);
    applyMotion(testStatsDetailsRef.current, `bar-${dir}-${suffix}`);
    applyMotion(testSideBodyRef.current, `side-${dir}-${suffix}`);

    const testCardEl = testCardRef.current;
    if (testCardEl) {
      const morphBodies = testCardEl.querySelectorAll<HTMLElement>('[data-card-morph-body]');
      for (const bodyEl of morphBodies) {
        applyMotion(bodyEl, `card-${dir}-${suffix}`);
      }
      const actionsEl = testCardEl.querySelector<HTMLElement>('.question-card-actions');
      applyMotion(actionsEl, `actions-fade-${suffix}`);
    }

    return () => {
      clearPendingDrawerTransition();
      if (drawerInnerEl) {
        drawerInnerEl.style.transition = '';
        drawerInnerEl.style.height = '';
      }
    };
  }, [hasHeaderControls, isStatsCollapsed, isTestSection, sectionKey]);

  useEffect(() => {
    const drawerInnerEl = statsDrawerInnerRef.current;
    return () => {
      if (drawerTransitionRafRef.current !== null) {
        window.cancelAnimationFrame(drawerTransitionRafRef.current);
        drawerTransitionRafRef.current = null;
      }
      if (drawerTransitionTimerRef.current !== null) {
        window.clearTimeout(drawerTransitionTimerRef.current);
        drawerTransitionTimerRef.current = null;
      }
      if (drawerInnerEl && drawerTransitionEndRef.current) {
        drawerInnerEl.removeEventListener('transitionend', drawerTransitionEndRef.current);
        drawerTransitionEndRef.current = null;
      }
    };
  }, []);

  return (
    <>
      {/* Persistent Left Stage */}
      <div
        ref={stageRef}
        inert={isRightExpanded}
        aria-hidden={isRightExpanded}
        className="question-stage min-w-0 lg:flex lg:h-full lg:min-h-0 lg:flex-col"
      >
        <div
          className="question-header-bar"
          data-has-controls={hasHeaderControls ? 'true' : 'false'}
        >
          <div className="header-tabs-slot">
            <div
              className={`workspace-tabs-layer ${
                isPracticeActive
                  ? 'workspace-tabs-layer-active'
                  : 'workspace-tabs-layer-inactive workspace-tabs-layer-inactive-left'
              }`}
              inert={!isPracticeActive}
              aria-hidden={!isPracticeActive}
            >
              <KeepAliveLayer isActive={isPracticeActive}>{headerTabs}</KeepAliveLayer>
            </div>
            <div
              ref={testHeaderTabsRef}
              className={`workspace-tabs-layer ${
                isTestSection
                  ? 'workspace-tabs-layer-active'
                  : 'workspace-tabs-layer-inactive workspace-tabs-layer-inactive-right'
              }`}
              inert={!isTestSection}
              aria-hidden={!isTestSection}
            />
          </div>

          <div className="header-controls-slot">
            <div
              className={`workspace-ctrl-layer ${
                isPracticeActive ? 'workspace-ctrl-layer-active' : 'workspace-ctrl-layer-inactive'
              }`}
              inert={!isPracticeActive}
              aria-hidden={!isPracticeActive}
            >
              <KeepAliveLayer isActive={isPracticeActive}>{headerControls}</KeepAliveLayer>
            </div>
            <div
              ref={testHeaderControlsRef}
              className={`workspace-ctrl-layer ${
                isTestControlsActive
                  ? 'workspace-ctrl-layer-active'
                  : 'workspace-ctrl-layer-inactive'
              }`}
              inert={!isTestControlsActive}
              aria-hidden={!isTestControlsActive}
            />
          </div>
        </div>

        <div
          ref={cardShellRef}
          className="workspace-card-shell relative flex h-[calc(100dvh-9.5rem)] min-h-0 min-w-0 flex-col sm:h-[calc(100dvh-8.75rem)] lg:h-auto lg:flex-1"
        >
          <div
            ref={cardBackdropRef}
            className={`contents workspace-card-backdrop-host ${
              isTestSection ? '' : 'workspace-card-backdrop-inactive'
            }`.trim()}
            inert={!isTestSection}
            aria-hidden={!isTestSection}
          />
          <div
            ref={cardFrameRef}
            data-ask-card="true"
            className={`question-card workspace-card-layered-host relative flex min-h-0 min-w-0 flex-1 flex-col rounded-xl ${cardClassName}`.trim()}
          >
            <div
              className={`workspace-card-layer ${
                isPracticeActive
                  ? 'workspace-card-layer-active'
                  : 'workspace-card-layer-inactive workspace-card-layer-inactive-left'
              }`}
              inert={!isPracticeActive}
              aria-hidden={!isPracticeActive}
            >
              <KeepAliveLayer isActive={isPracticeActive}>{cardContent}</KeepAliveLayer>
            </div>
            <div
              ref={testCardRef}
              className={`workspace-card-layer ${
                isTestSection
                  ? 'workspace-card-layer-active'
                  : 'workspace-card-layer-inactive workspace-card-layer-inactive-right'
              }`}
              inert={!isTestSection}
              aria-hidden={!isTestSection}
            />
          </div>
        </div>
      </div>

      {/* Persistent Right Panel */}
      <div className="history-card relative min-h-0 min-w-0 lg:flex lg:h-full lg:min-h-0 lg:flex-col">
        {isPracticeActive && rightPanelTabs ? (
          <div className="right-panel-tabs-wrap">{rightPanelTabs}</div>
        ) : null}

        <div className="right-panel-content-host">
          <div
            id="right-panel-tabpanel-history"
            role={isPracticeActive ? 'tabpanel' : undefined}
            aria-labelledby={isPracticeActive ? 'right-panel-tab-history' : undefined}
            className={`right-panel-layer right-panel-layer-history ${
              isTestSection || rightPanelTab === 'history'
                ? 'right-panel-layer-active'
                : 'right-panel-layer-inactive'
            }`.trim()}
            inert={!isTestSection && rightPanelTab === 'books'}
            aria-hidden={!isTestSection && rightPanelTab === 'books'}
          >
        <div className="stats-header flex shrink-0 flex-col">
          <div className="stats-top-row">
            <div className="workspace-stats-top-slot">
              <div
                className={`workspace-inline-layer ${
                  isPracticeActive
                    ? 'workspace-inline-layer-active'
                    : 'workspace-inline-layer-inactive workspace-inline-layer-inactive-left'
                }`}
                inert={!isPracticeActive}
                aria-hidden={!isPracticeActive}
              >
                <KeepAliveLayer isActive={isPracticeActive}>{statsTop}</KeepAliveLayer>
              </div>
              <div
                ref={testStatsTopRef}
                className={`workspace-inline-layer ${
                  isTestSection
                    ? 'workspace-inline-layer-active'
                    : 'workspace-inline-layer-inactive workspace-inline-layer-inactive-right'
                }`}
                inert={!isTestSection}
                aria-hidden={!isTestSection}
              />
            </div>

            <button
              type="button"
              onClick={onToggleStatsCollapsed}
              data-tooltip={isStatsCollapsed ? 'Show stats' : 'Hide stats'}
              aria-label={
                isStatsCollapsed ? 'Expand detailed statistics' : 'Collapse detailed statistics'
              }
              aria-expanded={!isStatsCollapsed}
              aria-controls="stats-details-drawer"
              className="stats-collapse-btn flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md"
            >
              <EdgeLight channel="copy" burstTiming="shutter" rimWidth={1.15} />
              <span
                className={`stats-collapse-chevron ${
                  isStatsCollapsed ? '' : 'stats-collapse-chevron-expanded'
                }`}
                aria-hidden="true"
              >
                <ChevronDownIcon className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>

          <div
            id="stats-details-drawer"
            className={`stats-details-drawer ${
              isStatsCollapsed ? '' : 'stats-details-drawer-open'
            }`}
            inert={isStatsCollapsed}
            aria-hidden={isStatsCollapsed}
          >
            <div ref={statsDrawerInnerRef} className="stats-details-drawer-inner">
              <div ref={statsDetailsSlotRef} className="workspace-stats-details-slot">
                <div
                  ref={practiceStatsDetailsRef}
                  className={`workspace-details-layer ${
                    isPracticeActive
                      ? 'workspace-details-layer-active'
                      : 'workspace-details-layer-inactive workspace-details-layer-inactive-left'
                  }`}
                  inert={!isPracticeActive}
                  aria-hidden={!isPracticeActive}
                >
                  <KeepAliveLayer isActive={isPracticeActive}>{statsDetails}</KeepAliveLayer>
                </div>
                <div
                  ref={testStatsDetailsRef}
                  className={`workspace-details-layer ${
                    isTestSection
                      ? 'workspace-details-layer-active'
                      : 'workspace-details-layer-inactive workspace-details-layer-inactive-right'
                  }`}
                  inert={!isTestSection}
                  aria-hidden={!isTestSection}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="workspace-side-body">
          <div
            className={`workspace-side-layer ${
              isPracticeActive
                ? 'workspace-side-layer-active'
                : 'workspace-side-layer-inactive workspace-side-layer-inactive-left'
            }`}
            inert={!isPracticeActive}
            aria-hidden={!isPracticeActive}
          >
            <KeepAliveLayer isActive={isPracticeActive}>{sideBody}</KeepAliveLayer>
          </div>
          <div
            ref={testSideBodyRef}
            className={`workspace-side-layer ${
              isTestSection
                ? 'workspace-side-layer-active'
                : 'workspace-side-layer-inactive workspace-side-layer-inactive-right'
            }`}
            inert={!isTestSection}
            aria-hidden={!isTestSection}
          />
        </div>
          </div>

          {isPracticeActive && rightPanelBooks ? (
            <div
              id="right-panel-tabpanel-books"
              role="tabpanel"
              aria-labelledby="right-panel-tab-books"
              className={`right-panel-layer right-panel-layer-books ${
                rightPanelTab === 'books'
                  ? 'right-panel-layer-active'
                  : 'right-panel-layer-inactive'
              }`.trim()}
              inert={rightPanelTab !== 'books'}
              aria-hidden={rightPanelTab !== 'books'}
            >
              {rightPanelBooks}
            </div>
          ) : null}
        </div>
      </div>

      {hosts && renderPortals ? renderPortals(hosts) : null}
    </>
  );
});
