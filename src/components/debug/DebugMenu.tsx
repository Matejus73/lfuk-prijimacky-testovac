import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  ACCENT_COLOR_PRESETS,
  applyDebugSettings,
  clampLogoGap,
  clampLogoGridSize,
  clampLogoHoverHole,
  clampLogoHoverRadius,
  clampLogoLoadSpeed,
  clampLogoRoughness,
  clampLogoRuggedness,
  clampLogoSdfRandomness,
  clampLogoSmoothness,
  clampShellPadding,
  DEFAULT_ACCENT_COLOR,
  MAX_LOGO_GAP,
  MAX_LOGO_GRID_SIZE,
  MAX_LOGO_HOVER_HOLE,
  MAX_LOGO_HOVER_RADIUS,
  MAX_LOGO_LOAD_SPEED,
  MAX_LOGO_ROUGHNESS,
  MAX_LOGO_RUGGEDNESS,
  MAX_LOGO_SDF_RANDOMNESS,
  MAX_LOGO_SMOOTHNESS,
  MAX_SHELL_PADDING,
  MIN_LOGO_GAP,
  MIN_LOGO_GRID_SIZE,
  MIN_LOGO_HOVER_HOLE,
  MIN_LOGO_HOVER_RADIUS,
  MIN_LOGO_LOAD_SPEED,
  MIN_LOGO_ROUGHNESS,
  MIN_LOGO_RUGGEDNESS,
  MIN_LOGO_SDF_RANDOMNESS,
  MIN_LOGO_SMOOTHNESS,
  MIN_SHELL_PADDING,
  normalizeAccentColor,
  loadStoredDebugSettings,
  saveStoredDebugSettings,
  type DebugSettingsState,
  type DebugThemeMode,
} from '../../utils/debugSettings.ts';
import { usePresence } from '../../utils/useAnimationHelpers.ts';
import {
  CloseIcon,
  DatabaseIcon,
  MoonIcon,
  NotesIcon,
  ResetIcon,
  SettingsIcon,
  SlidersIcon,
  SparklesIcon,
  SunIcon,
} from '../common/Icons.tsx';

interface DebugMenuProps {
  isOpen: boolean;
  onClose: () => void;
  fakeStatsEnabled: boolean;
  onToggleFakeStats: (enabled: boolean) => void;
  onReseedFakeStats: () => void;
  releaseVersionEnabled: boolean;
  onToggleReleaseVersion: (enabled: boolean) => void;
  logoHoverHole: number;
  onChangeLogoHoverHole: (hole: number) => void;
  logoHoverRadius: number;
  onChangeLogoHoverRadius: (radius: number) => void;
  logoLoadSpeed: number;
  onChangeLogoLoadSpeed: (speed: number) => void;
  logoGap: number;
  onChangeLogoGap: (gap: number) => void;
  logoGridSize: number;
  onChangeLogoGridSize: (gridSize: number) => void;
  logoSmoothness: number;
  onChangeLogoSmoothness: (smoothness: number) => void;
  logoSdfRandomness: number;
  onChangeLogoSdfRandomness: (randomness: number) => void;
  logoRuggedness: number;
  onChangeLogoRuggedness: (ruggedness: number) => void;
  logoRoughness: number;
  onChangeLogoRoughness: (roughness: number) => void;
}

export const DebugMenu = memo(function DebugMenu({
  isOpen,
  onClose,
  fakeStatsEnabled,
  onToggleFakeStats,
  onReseedFakeStats,
  releaseVersionEnabled,
  onToggleReleaseVersion,
  logoHoverHole,
  onChangeLogoHoverHole,
  logoHoverRadius,
  onChangeLogoHoverRadius,
  logoLoadSpeed,
  onChangeLogoLoadSpeed,
  logoGap,
  onChangeLogoGap,
  logoGridSize,
  onChangeLogoGridSize,
  logoSmoothness,
  onChangeLogoSmoothness,
  logoSdfRandomness,
  onChangeLogoSdfRandomness,
  logoRuggedness,
  onChangeLogoRuggedness,
  logoRoughness,
  onChangeLogoRoughness,
}: DebugMenuProps) {
  const [settings, setSettings] = useState<DebugSettingsState>(() => loadStoredDebugSettings());
  const hasDirtySettingsRef = useRef(false);
  const { shouldRender: shouldRenderPanel, isVisible: isPanelVisible } = usePresence(
    isOpen,
    180,
  );

  useEffect(() => {
    const merged: DebugSettingsState = {
      ...settings,
      fakeStats: fakeStatsEnabled,
      releaseVersion: releaseVersionEnabled,
      logoHoverHole,
      logoHoverRadius,
      logoLoadSpeed,
      logoGap,
      logoGridSize,
      logoSmoothness,
      logoSdfRandomness,
      logoRuggedness,
      logoRoughness,
      isOpen: false,
    };
    applyDebugSettings(merged);
    if (hasDirtySettingsRef.current) {
      saveStoredDebugSettings(merged);
    }
  }, [
    fakeStatsEnabled,
    logoGap,
    logoGridSize,
    logoHoverHole,
    logoHoverRadius,
    logoLoadSpeed,
    logoRoughness,
    logoRuggedness,
    logoSdfRandomness,
    logoSmoothness,
    releaseVersionEnabled,
    settings,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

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

  const handleLogoHoverHoleChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    const clamped = clampLogoHoverHole(value);
    setSettings((prev) => ({ ...prev, logoHoverHole: clamped }));
    onChangeLogoHoverHole(clamped);
  };

  const handleLogoHoverRadiusChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    const clamped = clampLogoHoverRadius(value);
    setSettings((prev) => ({ ...prev, logoHoverRadius: clamped }));
    onChangeLogoHoverRadius(clamped);
  };

  const handleLogoLoadSpeedChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    const clamped = clampLogoLoadSpeed(value);
    setSettings((prev) => ({ ...prev, logoLoadSpeed: clamped }));
    onChangeLogoLoadSpeed(clamped);
  };

  const handleLogoGapChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    const clamped = clampLogoGap(value);
    setSettings((prev) => ({ ...prev, logoGap: clamped }));
    onChangeLogoGap(clamped);
  };

  const handleLogoGridSizeChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    const clamped = clampLogoGridSize(value);
    setSettings((prev) => ({ ...prev, logoGridSize: clamped }));
    onChangeLogoGridSize(clamped);
  };

  const handleLogoSmoothnessChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    const clamped = clampLogoSmoothness(value);
    setSettings((prev) => ({ ...prev, logoSmoothness: clamped }));
    onChangeLogoSmoothness(clamped);
  };

  const handleLogoSdfRandomnessChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    const clamped = clampLogoSdfRandomness(value);
    setSettings((prev) => ({ ...prev, logoSdfRandomness: clamped }));
    onChangeLogoSdfRandomness(clamped);
  };

  const handleLogoRuggednessChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    const clamped = clampLogoRuggedness(value);
    setSettings((prev) => ({ ...prev, logoRuggedness: clamped }));
    onChangeLogoRuggedness(clamped);
  };

  const handleLogoRoughnessChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    const clamped = clampLogoRoughness(value);
    setSettings((prev) => ({ ...prev, logoRoughness: clamped }));
    onChangeLogoRoughness(clamped);
  };

  if (!shouldRenderPanel) {
    return null;
  }

  return (
    <div
      className={`settings-modal-backdrop ${isPanelVisible ? 'settings-modal-backdrop-open' : ''}`.trim()}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      inert={!isOpen}
      aria-hidden={!isOpen}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className={`settings-modal-window ${isPanelVisible ? 'settings-modal-window-open' : ''}`.trim()}
      >
        <header className="debug-fx-header">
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

        <div className="debug-fx-body">
          <div className="settings-section" role="group" aria-labelledby="settings-section-general">
            <h2 id="settings-section-general" className="settings-section-heading">
              Settings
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
          </div>

          <div className="settings-section-divider" aria-hidden="true" />

          <div className="settings-section" role="group" aria-labelledby="settings-section-debug">
            <h2 id="settings-section-debug" className="settings-section-heading">
              <SlidersIcon className="h-3.5 w-3.5 text-blue-600" />
              <span>Debug</span>
            </h2>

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
                <div className="debug-accent-swatches" role="group" aria-label="Accent colour presets">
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
                <span className="debug-slider-value" aria-live="polite">
                  {settings.shellPadding}px
                </span>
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
                  <span className="debug-menu-label">Hover strainer depth</span>
                  <span className="debug-menu-hint">How open the colander holes get on hover</span>
                </div>
                <span className="debug-slider-value" aria-live="polite">
                  {Math.round(logoHoverHole * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={MIN_LOGO_HOVER_HOLE}
                max={MAX_LOGO_HOVER_HOLE}
                step={0.02}
                value={logoHoverHole}
                onChange={(event) => handleLogoHoverHoleChange(Number(event.target.value))}
                aria-label="Hover strainer depth"
                className="debug-slider"
              />
            </div>

            <div className="debug-menu-row debug-menu-row-stack">
              <div className="debug-menu-row-head">
                <div className="debug-menu-meta">
                  <span className="debug-menu-label">Logo hover radius</span>
                  <span className="debug-menu-hint">Cursor spotlight radius on home logo</span>
                </div>
                <span className="debug-slider-value" aria-live="polite">
                  {Math.round(logoHoverRadius * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={MIN_LOGO_HOVER_RADIUS}
                max={MAX_LOGO_HOVER_RADIUS}
                step={0.02}
                value={logoHoverRadius}
                onChange={(event) => handleLogoHoverRadiusChange(Number(event.target.value))}
                aria-label="Logo hover radius"
                className="debug-slider"
              />
            </div>

            <div className="debug-menu-row debug-menu-row-stack">
              <div className="debug-menu-row-head">
                <div className="debug-menu-meta">
                  <span className="debug-menu-label">Load animation speed</span>
                  <span className="debug-menu-hint">Intro morph playback speed on home</span>
                </div>
                <span className="debug-slider-value" aria-live="polite">
                  {logoLoadSpeed.toFixed(2)}× ({Math.round(920 / logoLoadSpeed)}ms)
                </span>
              </div>
              <input
                type="range"
                min={MIN_LOGO_LOAD_SPEED}
                max={MAX_LOGO_LOAD_SPEED}
                step={0.05}
                value={logoLoadSpeed}
                onChange={(event) => handleLogoLoadSpeedChange(Number(event.target.value))}
                aria-label="Load animation speed"
                className="debug-slider"
              />
            </div>

            <div className="debug-menu-row debug-menu-row-stack">
              <div className="debug-menu-row-head">
                <div className="debug-menu-meta">
                  <span className="debug-menu-label">Letter gap</span>
                  <span className="debug-menu-hint">Optical tracking between Sito letters</span>
                </div>
                <span className="debug-slider-value" aria-live="polite">
                  {logoGap >= 0 ? `+${Math.round(logoGap * 1000)}` : Math.round(logoGap * 1000)} UPM
                </span>
              </div>
              <input
                type="range"
                min={MIN_LOGO_GAP}
                max={MAX_LOGO_GAP}
                step={0.002}
                value={logoGap}
                onChange={(event) => handleLogoGapChange(Number(event.target.value))}
                aria-label="Letter gap"
                className="debug-slider"
              />
            </div>

            <div className="debug-menu-row debug-menu-row-stack">
              <div className="debug-menu-row-head">
                <div className="debug-menu-meta">
                  <span className="debug-menu-label">Colander grid size</span>
                  <span className="debug-menu-hint">Spacing and cell scale of colander holes</span>
                </div>
                <span className="debug-slider-value" aria-live="polite">
                  {logoGridSize} UPM
                </span>
              </div>
              <input
                type="range"
                min={MIN_LOGO_GRID_SIZE}
                max={MAX_LOGO_GRID_SIZE}
                step={2}
                value={logoGridSize}
                onChange={(event) => handleLogoGridSizeChange(Number(event.target.value))}
                aria-label="Colander grid size"
                className="debug-slider"
              />
            </div>

            <div className="debug-menu-row debug-menu-row-stack">
              <div className="debug-menu-row-head">
                <div className="debug-menu-meta">
                  <span className="debug-menu-label">Hole SDF smoothness</span>
                  <span className="debug-menu-hint">Fillet softness where holes meet letters</span>
                </div>
                <span className="debug-slider-value" aria-live="polite">
                  {Math.round(logoSmoothness * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={MIN_LOGO_SMOOTHNESS}
                max={MAX_LOGO_SMOOTHNESS}
                step={0.02}
                value={logoSmoothness}
                onChange={(event) => handleLogoSmoothnessChange(Number(event.target.value))}
                aria-label="Hole SDF smoothness"
                className="debug-slider"
              />
            </div>

            <div className="debug-menu-row debug-menu-row-stack">
              <div className="debug-menu-row-head">
                <div className="debug-menu-meta">
                  <span className="debug-menu-label">SDF grate randomness</span>
                  <span className="debug-menu-hint">Random stickiness &amp; irregularity on font grate</span>
                </div>
                <span className="debug-slider-value" aria-live="polite">
                  {Math.round(logoSdfRandomness * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={MIN_LOGO_SDF_RANDOMNESS}
                max={MAX_LOGO_SDF_RANDOMNESS}
                step={0.02}
                value={logoSdfRandomness}
                onChange={(event) => handleLogoSdfRandomnessChange(Number(event.target.value))}
                aria-label="SDF grate randomness"
                className="debug-slider"
              />
            </div>

            <div className="debug-menu-row debug-menu-row-stack">
              <div className="debug-menu-row-head">
                <div className="debug-menu-meta">
                  <span className="debug-menu-label">Strainer ruggedness</span>
                  <span className="debug-menu-hint">Distressed edge grit in strainer state</span>
                </div>
                <span className="debug-slider-value" aria-live="polite">
                  {Math.round(logoRuggedness * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={MIN_LOGO_RUGGEDNESS}
                max={MAX_LOGO_RUGGEDNESS}
                step={0.05}
                value={logoRuggedness}
                onChange={(event) => handleLogoRuggednessChange(Number(event.target.value))}
                aria-label="Strainer ruggedness"
                className="debug-slider"
              />
            </div>

            <div className="debug-menu-row debug-menu-row-stack">
              <div className="debug-menu-row-head">
                <div className="debug-menu-meta">
                  <span className="debug-menu-label">Strainer roughness</span>
                  <span className="debug-menu-hint">Grain size of the distressed strainer grit</span>
                </div>
                <span className="debug-slider-value" aria-live="polite">
                  {logoRoughness.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={MIN_LOGO_ROUGHNESS}
                max={MAX_LOGO_ROUGHNESS}
                step={0.05}
                value={logoRoughness}
                onChange={(event) => handleLogoRoughnessChange(Number(event.target.value))}
                aria-label="Strainer roughness"
                className="debug-slider"
              />
            </div>

            <div className="debug-menu-row">
              <div className="debug-menu-meta">
                <span className="debug-menu-label">
                  <DatabaseIcon className="h-3.5 w-3.5 text-blue-600" />
                  <span>Fake stats</span>
                </span>
                <span className="debug-menu-hint">
                  {fakeStatsEnabled ? 'Mock stats active (real backed up)' : 'Load mock progress & flags'}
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
                  Show Notes button instead of question editor
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={releaseVersionEnabled}
                aria-label="Toggle release version"
                onClick={handleToggleReleaseVersion}
                className={`debug-switch ${releaseVersionEnabled ? 'debug-switch-on' : ''}`.trim()}
              >
                <span className="debug-switch-thumb" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
});
