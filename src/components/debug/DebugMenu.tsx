import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  ACCENT_COLOR_PRESETS,
  applyDebugSettings,
  clampHistoryEdgeSmoothness,
  clampHistoryEdgeSoftness,
  clampShellPadding,
  countDebugSettingsChanges,
  DEFAULT_ACCENT_COLOR,
  DEFAULT_HISTORY_EDGE_SMOOTHNESS,
  DEFAULT_HISTORY_EDGE_SOFTNESS,
  DEFAULT_SHELL_PADDING,
  formatDebugSettingsChanges,
  getDebugSettingsChanges,
  loadStoredDebugSettings,
  MAX_HISTORY_EDGE_SMOOTHNESS,
  MAX_HISTORY_EDGE_SOFTNESS,
  MAX_SHELL_PADDING,
  MIN_HISTORY_EDGE_SMOOTHNESS,
  MIN_HISTORY_EDGE_SOFTNESS,
  MIN_SHELL_PADDING,
  normalizeAccentColor,
  saveStoredDebugSettings,
  type DebugSettingsState,
  type DebugThemeMode,
} from '../../utils/debugSettingsCore.ts';
import { usePresence } from '../../utils/useAnimationHelpers.ts';
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  CopyIcon,
  DatabaseIcon,
  MoonIcon,
  NotesIcon,
  ResetIcon,
  SettingsIcon,
  SlidersIcon,
  SparklesIcon,
  SunIcon,
} from '../common/Icons.tsx';

type SettingsTab = 'general' | 'debug';
type DebugGroupId = 'workspace' | 'dataBuild';

interface DebugGroupCardProps {
  id: DebugGroupId;
  title: string;
  icon: ReactNode;
  badge?: string;
  badgeActive?: boolean;
  isOpen: boolean;
  onToggle: (id: DebugGroupId) => void;
  children: ReactNode;
}

function DebugGroupCard({
  id,
  title,
  icon,
  badge,
  badgeActive = false,
  isOpen,
  onToggle,
  children,
}: DebugGroupCardProps) {
  return (
    <section className="debug-group-card">
      <div className="debug-group-header">
        <button
          type="button"
          className="debug-group-trigger"
          aria-expanded={isOpen}
          aria-controls={`debug-group-${id}`}
          onClick={() => onToggle(id)}
        >
          <span className="debug-group-title">
            {icon}
            <span>{title}</span>
          </span>
          <span className="debug-group-right">
            {badge && (
              <span
                className={`debug-group-badge ${badgeActive ? 'debug-group-badge-active' : ''}`.trim()}
              >
                {badge}
              </span>
            )}
            <ChevronDownIcon
              className={`debug-group-chevron h-3.5 w-3.5 ${
                isOpen ? 'debug-group-chevron-open' : ''
              }`.trim()}
            />
          </span>
        </button>
      </div>
      <div
        id={`debug-group-${id}`}
        className={`debug-group-drawer ${isOpen ? 'debug-group-drawer-open' : ''}`.trim()}
        inert={!isOpen}
        aria-hidden={!isOpen}
      >
        <div className="debug-group-drawer-inner">
          <div className="debug-group-content">{children}</div>
        </div>
      </div>
    </section>
  );
}

interface DebugMenuProps {
  isOpen: boolean;
  onClose: () => void;
  fakeStatsEnabled: boolean;
  onToggleFakeStats: (enabled: boolean) => void;
  onReseedFakeStats: () => void;
  releaseVersionEnabled: boolean;
  onToggleReleaseVersion: (enabled: boolean) => void;
}

export const DebugMenu = memo(function DebugMenu({
  isOpen,
  onClose,
  fakeStatsEnabled,
  onToggleFakeStats,
  onReseedFakeStats,
  releaseVersionEnabled,
  onToggleReleaseVersion,
}: DebugMenuProps) {
  const [settings, setSettings] = useState<DebugSettingsState>(() => loadStoredDebugSettings());
  const [activeTab, setActiveTab] = useState<SettingsTab>('debug');
  const [openGroups, setOpenGroups] = useState<Record<DebugGroupId, boolean>>({
    workspace: true,
    dataBuild: true,
  });
  const hasDirtySettingsRef = useRef(false);
  const windowRef = useRef<HTMLElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const { shouldRender: shouldRenderPanel, isVisible: isPanelVisible } = usePresence(
    isOpen,
    180,
  );

  const mergedSettings = useMemo<DebugSettingsState>(
    () => ({
      ...settings,
      fakeStats: fakeStatsEnabled,
      releaseVersion: releaseVersionEnabled,
      isOpen: false,
    }),
    [fakeStatsEnabled, releaseVersionEnabled, settings],
  );

  const changesCount = useMemo(
    () => countDebugSettingsChanges(getDebugSettingsChanges(mergedSettings)),
    [mergedSettings],
  );

  useEffect(() => {
    if (!hasDirtySettingsRef.current) return;
    applyDebugSettings(mergedSettings);
    saveStoredDebugSettings(mergedSettings);
  }, [mergedSettings]);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    },
    [],
  );

  useEffect(() => {
    if (!isOpen) {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (typeof document !== 'undefined' && document.querySelector('dialog[open]')) {
          return;
        }
        event.preventDefault();
        onClose();
      }
    };
    const handleResize = () => {
      setDragOffset({ x: 0, y: 0 });
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, onClose]);

  const handleHeaderPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement | null)?.closest('button')) return;
    const panel = windowRef.current;
    if (!panel) return;
    dragCleanupRef.current?.();
    const startX = event.clientX;
    const startY = event.clientY;
    const initialX = dragOffset.x;
    const initialY = dragOffset.y;
    const rect = panel.getBoundingClientRect();
    const minDx = 8 - (rect.left - initialX);
    const maxDx = window.innerWidth - 8 - (rect.right - initialX);
    const minDy = 8 - (rect.top - initialY);
    const maxDy = window.innerHeight - 8 - (rect.bottom - initialY);

    setIsDragging(true);
    const handleMove = (moveEvent: PointerEvent) => {
      const nextX = Math.min(maxDx, Math.max(minDx, initialX + (moveEvent.clientX - startX)));
      const nextY = Math.min(maxDy, Math.max(minDy, initialY + (moveEvent.clientY - startY)));
      setDragOffset({ x: nextX, y: nextY });
    };
    const cleanup = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
    };
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  };

  const handleToggleGroup = (id: DebugGroupId) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSetTheme = (theme: DebugThemeMode) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, theme }));
  };

  const handleSetAccentColor = (accentColor: string) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, accentColor: normalizeAccentColor(accentColor) }));
  };

  const handleToggleRimlight = () => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, rimlight: !prev.rimlight }));
  };

  const handleShellPaddingChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, shellPadding: clampShellPadding(value) }));
  };

  const handleHistoryEdgeSoftnessChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({
      ...prev,
      historyEdgeSoftness: clampHistoryEdgeSoftness(value),
    }));
  };

  const handleHistoryEdgeSmoothnessChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({
      ...prev,
      historyEdgeSmoothness: clampHistoryEdgeSmoothness(value),
    }));
  };

  const handleToggleFakeStats = () => {
    hasDirtySettingsRef.current = true;
    const next = !fakeStatsEnabled;
    setSettings((prev) => ({ ...prev, fakeStats: next }));
    onToggleFakeStats(next);
  };

  const handleToggleReleaseVersion = () => {
    hasDirtySettingsRef.current = true;
    const next = !releaseVersionEnabled;
    setSettings((prev) => ({ ...prev, releaseVersion: next }));
    onToggleReleaseVersion(next);
  };

  const handleCopyDebugChanges = async () => {
    const text = formatDebugSettingsChanges(mergedSettings);
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      document.body.removeChild(textarea);
    }

    setCopyStatus(copied ? 'copied' : 'failed');
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopyStatus('idle');
    }, 1800);
  };

  if (!shouldRenderPanel) {
    return null;
  }

  return (
    <div
      className={`settings-modal-backdrop ${isPanelVisible ? 'settings-modal-backdrop-open' : ''}`.trim()}
      inert={!isOpen}
      aria-hidden={!isOpen}
    >
      <section
        ref={windowRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby="settings-modal-title"
        className={`settings-modal-window ${isPanelVisible ? 'settings-modal-window-open' : ''} ${
          isDragging ? 'settings-modal-window-dragging' : ''
        }`.trim()}
        style={
          {
            '--settings-drag-x': `${dragOffset.x}px`,
            '--settings-drag-y': `${dragOffset.y}px`,
          } as CSSProperties
        }
      >
        <header
          className={`debug-fx-header ${isDragging ? 'debug-fx-header-dragging' : ''}`.trim()}
          onPointerDown={handleHeaderPointerDown}
        >
          <div className="debug-fx-title" id="settings-modal-title">
            <SettingsIcon className="h-4 w-4 text-blue-600" />
            <span>Settings</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="debug-fx-icon-action"
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        </header>

        <div className="settings-top-tabs-bar">
          <div className="settings-top-tabs" role="tablist" aria-label="Settings sections">
            <button
              id="settings-tab-general"
              type="button"
              role="tab"
              aria-selected={activeTab === 'general'}
              onClick={() => setActiveTab('general')}
              className={`settings-top-tab ${
                activeTab === 'general' ? 'settings-top-tab-active' : ''
              }`.trim()}
            >
              <SettingsIcon className="h-3.5 w-3.5" />
              <span>General</span>
            </button>
            <button
              id="settings-tab-debug"
              type="button"
              role="tab"
              aria-selected={activeTab === 'debug'}
              onClick={() => setActiveTab('debug')}
              className={`settings-top-tab ${
                activeTab === 'debug' ? 'settings-top-tab-active' : ''
              }`.trim()}
            >
              <SlidersIcon className="h-3.5 w-3.5" />
              <span>Debug</span>
            </button>
          </div>
        </div>

        <div className="debug-fx-body">
          {activeTab === 'general' ? (
            <div
              className="settings-section"
              role="tabpanel"
              aria-labelledby="settings-tab-general"
            >
              <h2 className="settings-section-heading">
                <SettingsIcon className="h-3.5 w-3.5 text-blue-600" />
                <span>General</span>
              </h2>

              <div className="debug-menu-row">
                <div className="debug-menu-meta">
                  <span className="debug-menu-label">Appearance</span>
                  <span className="debug-menu-hint">Dark or light theme</span>
                </div>
                <div className="debug-theme-segmented" role="group" aria-label="Theme mode">
                  <button
                    type="button"
                    onClick={() => handleSetTheme('dark')}
                    aria-pressed={settings.theme === 'dark'}
                    className={`debug-theme-btn ${
                      settings.theme === 'dark' ? 'debug-theme-btn-active' : ''
                    }`.trim()}
                  >
                    <MoonIcon className="h-3 w-3" />
                    <span>Dark</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetTheme('light')}
                    aria-pressed={settings.theme === 'light'}
                    className={`debug-theme-btn ${
                      settings.theme === 'light' ? 'debug-theme-btn-active' : ''
                    }`.trim()}
                  >
                    <SunIcon className="h-3 w-3" />
                    <span>Light</span>
                  </button>
                </div>
              </div>

              <div className="settings-section-divider" aria-hidden="true" />

              <div className="debug-menu-row debug-menu-row-stack">
                <div className="debug-menu-row-head">
                  <div className="debug-menu-meta">
                    <span className="debug-menu-label">Accent colour</span>
                    <span className="debug-menu-hint">
                      Brand &amp; selection highlight (auto-tuned for theme)
                    </span>
                  </div>
                  <span className="debug-slider-value" aria-live="polite">
                    {settings.accentColor.toUpperCase()}
                  </span>
                </div>
                <div className="debug-accent-controls">
                  <div
                    className="debug-accent-swatches"
                    role="group"
                    aria-label="Accent colour presets"
                  >
                    {ACCENT_COLOR_PRESETS.map((preset) => {
                      const isSelected =
                        settings.accentColor.toLowerCase() === preset.value.toLowerCase();
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSetAccentColor(preset.value)}
                          aria-label={`${preset.label} (${preset.value})`}
                          aria-pressed={isSelected}
                          data-tooltip={preset.label}
                          className={`debug-accent-swatch ${
                            isSelected ? 'debug-accent-swatch-active' : ''
                          }`.trim()}
                          style={{ '--swatch-color': preset.value } as CSSProperties}
                        />
                      );
                    })}
                  </div>
                  <div className="debug-accent-picker-wrap">
                    <input
                      type="color"
                      value={settings.accentColor}
                      onChange={(event) => handleSetAccentColor(event.target.value)}
                      aria-label="Custom accent colour"
                      className="debug-accent-picker"
                    />
                    {settings.accentColor.toLowerCase() !== DEFAULT_ACCENT_COLOR && (
                      <button
                        type="button"
                        onClick={() => handleSetAccentColor(DEFAULT_ACCENT_COLOR)}
                        data-tooltip="Reset accent colour"
                        aria-label="Reset accent colour"
                        className="debug-fx-icon-action"
                      >
                        <ResetIcon className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div
              className="debug-group-list"
              role="tabpanel"
              aria-labelledby="settings-tab-debug"
            >
              <div className="debug-changes-bar">
                <span className="debug-changes-summary">
                  {changesCount === 0
                    ? 'No changes from defaults'
                    : `${changesCount} ${changesCount === 1 ? 'change' : 'changes'} from defaults`}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyDebugChanges()}
                  disabled={changesCount === 0}
                  className={`debug-copy-btn ${
                    copyStatus === 'copied'
                      ? 'debug-copy-btn-copied'
                      : copyStatus === 'failed'
                        ? 'debug-copy-btn-failed'
                        : ''
                  }`.trim()}
                  aria-label="Copy all debug changes"
                  data-tooltip="Copy changed debug settings to paste in chat"
                >
                  {copyStatus === 'copied' ? (
                    <>
                      <CheckIcon className="h-3.5 w-3.5" />
                      <span>Copied!</span>
                    </>
                  ) : copyStatus === 'failed' ? (
                    <span>Copy failed</span>
                  ) : (
                    <>
                      <CopyIcon className="h-3.5 w-3.5" />
                      <span>Copy changes</span>
                    </>
                  )}
                </button>
              </div>

              <DebugGroupCard
                id="workspace"
                title="Workspace & UI"
                icon={<SlidersIcon className="h-3.5 w-3.5 text-blue-600" />}
                badge={settings.rimlight ? 'Rim on' : `${settings.shellPadding}px`}
                badgeActive={settings.rimlight}
                isOpen={openGroups.workspace}
                onToggle={handleToggleGroup}
              >
                <div className="debug-menu-row">
                  <div className="debug-menu-meta">
                    <span className="debug-menu-label">
                      <SparklesIcon className="h-3.5 w-3.5 text-blue-600" />
                      <span>Rimlight</span>
                    </span>
                    <span className="debug-menu-hint">Element outline &amp; edge lighting</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.rimlight}
                    aria-label="Toggle rimlight"
                    onClick={handleToggleRimlight}
                    className={`debug-switch ${settings.rimlight ? 'debug-switch-on' : ''}`.trim()}
                  >
                    <span className="debug-switch-thumb" aria-hidden="true" />
                  </button>
                </div>

                <div className="debug-menu-row debug-menu-row-stack">
                  <div className="debug-menu-row-head">
                    <div className="debug-menu-meta">
                      <span className="debug-menu-label">Outer padding</span>
                      <span className="debug-menu-hint">Space around main workspace</span>
                    </div>
                    <div className="debug-menu-actions">
                      {settings.shellPadding !== DEFAULT_SHELL_PADDING && (
                        <button
                          type="button"
                          onClick={() => handleShellPaddingChange(DEFAULT_SHELL_PADDING)}
                          data-tooltip="Reset outer padding"
                          aria-label="Reset outer padding"
                          className="debug-fx-icon-action"
                        >
                          <ResetIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <span className="debug-slider-value" aria-live="polite">
                        {settings.shellPadding}px
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={MIN_SHELL_PADDING}
                    max={MAX_SHELL_PADDING}
                    step={2}
                    value={settings.shellPadding}
                    onChange={(event) => handleShellPaddingChange(Number(event.target.value))}
                    aria-label="Outer padding"
                    className="debug-slider"
                  />
                </div>

                <div className="debug-menu-row debug-menu-row-stack">
                  <div className="debug-menu-row-head">
                    <div className="debug-menu-meta">
                      <span className="debug-menu-label">History cutoff height</span>
                      <span className="debug-menu-hint">
                        Size of top &amp; bottom fade on history lists
                      </span>
                    </div>
                    <div className="debug-menu-actions">
                      {settings.historyEdgeSoftness !== DEFAULT_HISTORY_EDGE_SOFTNESS && (
                        <button
                          type="button"
                          onClick={() =>
                            handleHistoryEdgeSoftnessChange(DEFAULT_HISTORY_EDGE_SOFTNESS)
                          }
                          data-tooltip="Reset history cutoff height"
                          aria-label="Reset history cutoff height"
                          className="debug-fx-icon-action"
                        >
                          <ResetIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <span className="debug-slider-value" aria-live="polite">
                        {settings.historyEdgeSoftness}px
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={MIN_HISTORY_EDGE_SOFTNESS}
                    max={MAX_HISTORY_EDGE_SOFTNESS}
                    step={2}
                    value={settings.historyEdgeSoftness}
                    onChange={(event) =>
                      handleHistoryEdgeSoftnessChange(Number(event.target.value))
                    }
                    aria-label="History cutoff height"
                    className="debug-slider"
                  />
                </div>

                <div className="debug-menu-row debug-menu-row-stack">
                  <div className="debug-menu-row-head">
                    <div className="debug-menu-meta">
                      <span className="debug-menu-label">History cutoff smoothness</span>
                      <span className="debug-menu-hint">
                        Sharpness vs. smoothness of the fade curve
                      </span>
                    </div>
                    <div className="debug-menu-actions">
                      {settings.historyEdgeSmoothness !== DEFAULT_HISTORY_EDGE_SMOOTHNESS && (
                        <button
                          type="button"
                          onClick={() =>
                            handleHistoryEdgeSmoothnessChange(DEFAULT_HISTORY_EDGE_SMOOTHNESS)
                          }
                          data-tooltip="Reset history cutoff smoothness"
                          aria-label="Reset history cutoff smoothness"
                          className="debug-fx-icon-action"
                        >
                          <ResetIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <span className="debug-slider-value" aria-live="polite">
                        {settings.historyEdgeSmoothness}%
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={MIN_HISTORY_EDGE_SMOOTHNESS}
                    max={MAX_HISTORY_EDGE_SMOOTHNESS}
                    step={5}
                    value={settings.historyEdgeSmoothness}
                    onChange={(event) =>
                      handleHistoryEdgeSmoothnessChange(Number(event.target.value))
                    }
                    aria-label="History cutoff smoothness"
                    className="debug-slider"
                  />
                </div>
              </DebugGroupCard>

              <DebugGroupCard
                id="dataBuild"
                title="Data & Build"
                icon={<DatabaseIcon className="h-3.5 w-3.5 text-blue-600" />}
                badge={fakeStatsEnabled ? 'Fake data' : 'Real data'}
                badgeActive={fakeStatsEnabled}
                isOpen={openGroups.dataBuild}
                onToggle={handleToggleGroup}
              >
                <div className="debug-menu-row">
                  <div className="debug-menu-meta">
                    <span className="debug-menu-label">
                      <DatabaseIcon className="h-3.5 w-3.5 text-blue-600" />
                      <span>Fake stats</span>
                    </span>
                    <span className="debug-menu-hint">
                      {fakeStatsEnabled
                        ? 'Mock stats active (real backed up)'
                        : 'Load mock progress & flags'}
                    </span>
                  </div>
                  <div className="debug-menu-actions">
                    {fakeStatsEnabled && (
                      <button
                        type="button"
                        onClick={onReseedFakeStats}
                        data-tooltip="Regenerate fake stats"
                        aria-label="Regenerate fake stats"
                        className="debug-fx-icon-action"
                      >
                        <ResetIcon className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={fakeStatsEnabled}
                      aria-label="Toggle fake stats"
                      onClick={handleToggleFakeStats}
                      className={`debug-switch ${fakeStatsEnabled ? 'debug-switch-on' : ''}`.trim()}
                    >
                      <span className="debug-switch-thumb" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="debug-menu-row">
                  <div className="debug-menu-meta">
                    <span className="debug-menu-label">
                      <NotesIcon className="h-3.5 w-3.5 text-blue-600" />
                      <span>Release version</span>
                    </span>
                    <span className="debug-menu-hint">
                      Hide sidebar &amp; show Notes instead of question editor
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={releaseVersionEnabled}
                    aria-label="Toggle release version"
                    onClick={handleToggleReleaseVersion}
                    className={`debug-switch ${
                      releaseVersionEnabled ? 'debug-switch-on' : ''
                    }`.trim()}
                  >
                    <span className="debug-switch-thumb" aria-hidden="true" />
                  </button>
                </div>
              </DebugGroupCard>
            </div>
          )}
        </div>
      </section>
    </div>
  );
});
