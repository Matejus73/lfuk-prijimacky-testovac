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
  clampHistoryEdgeSoftness,
  clampLineWidth,
  clampPhotoCelShade,
  clampPhotoComic,
  clampPhotoGrayscale,
  clampPhotoOutline,
  clampPhotoOutlineSmoothness,
  clampPhotoPrint,
  clampPhotoPrintSize,
  clampShadowIntensity,
  clampShadowSmoothness,
  clampShadowSpread,
  clampShellPadding,
  clampThumbBottomMaxAngle,
  clampThumbTopMaxAngle,
  countDebugSettingsChanges,
  DEFAULT_ACCENT_COLOR,
  DEFAULT_HERO_PHOTO_OUTLINE_COLOR,
  DEFAULT_HISTORY_EDGE_SOFTNESS,
  DEFAULT_LIGHT_HERO_PHOTO_OUTLINE_COLOR,
  DEFAULT_LIGHT_TICKET_COLOR,
  DEFAULT_LIGHT_TICKET_TITLE_COLOR,
  DEFAULT_LINE_LIGHT,
  DEFAULT_LINE_MEDIUM,
  DEFAULT_LINE_THICK,
  DEFAULT_PHOTO_CEL_SHADE,
  DEFAULT_PHOTO_COMIC,
  DEFAULT_PHOTO_GRAYSCALE,
  DEFAULT_PHOTO_OUTLINE,
  DEFAULT_PHOTO_OUTLINE_COLOR,
  DEFAULT_PHOTO_OUTLINE_SMOOTHNESS,
  DEFAULT_PHOTO_PRINT,
  DEFAULT_PHOTO_PRINT_SIZE,
  DEFAULT_SHADOW_INTENSITY,
  DEFAULT_SHADOW_SMOOTHNESS,
  DEFAULT_SHADOW_SPREAD,
  DEFAULT_SHELL_PADDING,
  DEFAULT_THUMB_BOTTOM_MAX_ANGLE,
  DEFAULT_THUMB_TOP_MAX_ANGLE,
  DEFAULT_TICKET_COLOR,
  formatDebugSettingsChanges,
  getDebugSettingsChanges,
  LIGHT_TICKET_COLOR_PRESETS,
  LIGHT_TICKET_TITLE_COLOR_PRESETS,
  loadStoredDebugSettings,
  MAX_LINE_WIDTH,
  MAX_HISTORY_EDGE_SOFTNESS,
  MAX_PHOTO_CEL_SHADE,
  MAX_PHOTO_COMIC,
  MAX_PHOTO_GRAYSCALE,
  MAX_PHOTO_OUTLINE,
  MAX_PHOTO_OUTLINE_SMOOTHNESS,
  MAX_PHOTO_PRINT,
  MAX_PHOTO_PRINT_SIZE,
  MAX_SHADOW_INTENSITY,
  MAX_SHADOW_SMOOTHNESS,
  MAX_SHADOW_SPREAD,
  MAX_SHELL_PADDING,
  MAX_THUMB_BOTTOM_MAX_ANGLE,
  MAX_THUMB_TOP_MAX_ANGLE,
  MIN_LINE_WIDTH,
  MIN_HISTORY_EDGE_SOFTNESS,
  MIN_PHOTO_CEL_SHADE,
  MIN_PHOTO_COMIC,
  MIN_PHOTO_GRAYSCALE,
  MIN_PHOTO_OUTLINE,
  MIN_PHOTO_OUTLINE_SMOOTHNESS,
  MIN_PHOTO_PRINT,
  MIN_PHOTO_PRINT_SIZE,
  MIN_SHADOW_INTENSITY,
  MIN_SHADOW_SMOOTHNESS,
  MIN_SHADOW_SPREAD,
  MIN_SHELL_PADDING,
  MIN_THUMB_BOTTOM_MAX_ANGLE,
  MIN_THUMB_TOP_MAX_ANGLE,
  normalizeAccentColor,
  normalizeHeroPhotoOutlineColor,
  normalizeLightHeroPhotoOutlineColor,
  normalizeLightTicketTitleColor,
  normalizePhotoOutlineColor,
  normalizeTicketColor,
  PHOTO_EFFECT_TARGET_OPTIONS,
  PHOTO_OUTLINE_COLOR_PRESETS,
  resolveThemeTicketColor,
  saveStoredDebugSettings,
  TICKET_COLOR_PRESETS,
  type DebugSettingsState,
  type DebugThemeMode,
  type PhotoEffectTargetId,
  type PhotoEffectTargets,
} from '../../utils/debugSettings.ts';
import { usePresence } from '../../utils/useAnimationHelpers.ts';
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  CopyIcon,
  DatabaseIcon,
  ImagePlaceholderIcon,
  MoonIcon,
  NotesIcon,
  ResetIcon,
  SettingsIcon,
  SlidersIcon,
  SparklesIcon,
  SunIcon,
} from '../common/Icons.tsx';

type SettingsTab = 'general' | 'debug';
type DebugGroupId =
  | 'photoEffects'
  | 'photoTargets'
  | 'shadows'
  | 'cutoutShadows'
  | 'workspace'
  | 'ipadThumb'
  | 'dataBuild';

interface DebugGroupCardProps {
  id: DebugGroupId;
  title: string;
  icon: ReactNode;
  badge?: string;
  badgeActive?: boolean;
  isOpen: boolean;
  onToggle: (id: DebugGroupId) => void;
  headerAction?: ReactNode;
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
  headerAction,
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
          <span className="debug-group-title-wrap">
            {icon}
            <span className="debug-group-title">{title}</span>
            {badge !== undefined && (
              <span
                className={`debug-group-badge ${badgeActive ? 'debug-group-badge-active' : ''}`.trim()}
              >
                {badge}
              </span>
            )}
          </span>
          <ChevronDownIcon
            className={`h-3.5 w-3.5 debug-group-chevron ${
              isOpen ? 'debug-group-chevron-open' : ''
            }`.trim()}
          />
        </button>
        {headerAction}
      </div>
      {isOpen && (
        <div id={`debug-group-${id}`} className="debug-group-body">
          {children}
        </div>
      )}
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
    photoEffects: true,
    photoTargets: true,
    shadows: true,
    cutoutShadows: true,
    workspace: true,
    ipadThumb: false,
    dataBuild: false,
  });
  const hasDirtySettingsRef = useRef(false);
  const windowRef = useRef<HTMLElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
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
    applyDebugSettings(mergedSettings);
    if (hasDirtySettingsRef.current) {
      saveStoredDebugSettings(mergedSettings);
    }
  }, [mergedSettings]);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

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

  const handleToggleGroup = (groupId: DebugGroupId) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleSetTheme = (theme: DebugThemeMode) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, theme }));
  };

  const handleSetAccentColor = (accentColor: string) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, accentColor: normalizeAccentColor(accentColor) }));
  };

  const handleSetTicketColor = (ticketColor: string) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, ticketColor: normalizeTicketColor(ticketColor) }));
  };

  const handleSetLightTicketTitleColor = (color: string) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({
      ...prev,
      lightTicketTitleColor: normalizeLightTicketTitleColor(color),
    }));
  };

  const handleToggleRimlight = () => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, rimlight: !prev.rimlight }));
  };

  const handleShellPaddingChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, shellPadding: clampShellPadding(value) }));
  };

  const handleLineTierChange = (
    key: 'lineThick' | 'lineMedium' | 'lineLight',
    value: number,
  ) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, [key]: clampLineWidth(value) }));
  };

  const handleHistoryEdgeSoftnessChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({
      ...prev,
      historyEdgeSoftness: clampHistoryEdgeSoftness(value),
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

  const handlePhotoOutlineChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, photoOutline: clampPhotoOutline(value) }));
  };

  const handlePhotoOutlineSmoothnessChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({
      ...prev,
      photoOutlineSmoothness: clampPhotoOutlineSmoothness(value),
    }));
  };

  const handlePhotoGrayscaleChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, photoGrayscale: clampPhotoGrayscale(value) }));
  };

  const handlePhotoCelShadeChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, photoCelShade: clampPhotoCelShade(value) }));
  };

  const handlePhotoComicChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, photoComic: clampPhotoComic(value) }));
  };

  const handlePhotoPrintChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, photoPrint: clampPhotoPrint(value) }));
  };

  const handlePhotoPrintSizeChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, photoPrintSize: clampPhotoPrintSize(value) }));
  };

  const handleResetPhotoEffects = () => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({
      ...prev,
      photoOutline: DEFAULT_PHOTO_OUTLINE,
      photoOutlineSmoothness: DEFAULT_PHOTO_OUTLINE_SMOOTHNESS,
      photoOutlineColor: DEFAULT_PHOTO_OUTLINE_COLOR,
      photoHeroOutlineColor: DEFAULT_HERO_PHOTO_OUTLINE_COLOR,
      photoLightHeroOutlineColor: DEFAULT_LIGHT_HERO_PHOTO_OUTLINE_COLOR,
      photoGrayscale: DEFAULT_PHOTO_GRAYSCALE,
      photoCelShade: DEFAULT_PHOTO_CEL_SHADE,
      photoComic: DEFAULT_PHOTO_COMIC,
      photoPrint: DEFAULT_PHOTO_PRINT,
      photoPrintSize: DEFAULT_PHOTO_PRINT_SIZE,
    }));
  };

  type ShadowSettingKey =
    | 'shadowIntensity'
    | 'shadowSpread'
    | 'shadowSmoothness'
    | 'cutoutShadowIntensity'
    | 'cutoutShadowSpread'
    | 'cutoutShadowSmoothness';

  const handleShadowSettingChange = (key: ShadowSettingKey, value: number) => {
    hasDirtySettingsRef.current = true;
    const clamped = key.endsWith('Intensity')
      ? clampShadowIntensity(value)
      : key.endsWith('Spread')
        ? clampShadowSpread(value)
        : clampShadowSmoothness(value);
    setSettings((prev) => ({ ...prev, [key]: clamped }));
  };

  const handleResetLogoShadows = () => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({
      ...prev,
      shadowIntensity: DEFAULT_SHADOW_INTENSITY,
      shadowSpread: DEFAULT_SHADOW_SPREAD,
      shadowSmoothness: DEFAULT_SHADOW_SMOOTHNESS,
    }));
  };

  const handleResetCutoutShadows = () => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({
      ...prev,
      cutoutShadowIntensity: DEFAULT_SHADOW_INTENSITY,
      cutoutShadowSpread: DEFAULT_SHADOW_SPREAD,
      cutoutShadowSmoothness: DEFAULT_SHADOW_SMOOTHNESS,
    }));
  };

  const handleThumbTopMaxAngleChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, thumbTopMaxAngle: clampThumbTopMaxAngle(value) }));
  };

  const handleThumbBottomMaxAngleChange = (value: number) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({ ...prev, thumbBottomMaxAngle: clampThumbBottomMaxAngle(value) }));
  };

  const handleResetIpadThumb = () => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({
      ...prev,
      thumbTopMaxAngle: DEFAULT_THUMB_TOP_MAX_ANGLE,
      thumbBottomMaxAngle: DEFAULT_THUMB_BOTTOM_MAX_ANGLE,
    }));
  };

  const handleTogglePhotoTarget = (targetId: PhotoEffectTargetId) => {
    hasDirtySettingsRef.current = true;
    setSettings((prev) => ({
      ...prev,
      photoTargets: {
        ...prev.photoTargets,
        [targetId]: !prev.photoTargets[targetId],
      },
    }));
  };

  const handleSetPhotoTargetPreset = (preset: 'all' | 'color' | 'none') => {
    hasDirtySettingsRef.current = true;
    const nextTargets = PHOTO_EFFECT_TARGET_OPTIONS.reduce<PhotoEffectTargets>((acc, option) => {
      acc[option.id] =
        preset === 'all' ? true : preset === 'color' ? option.isColorCutout : false;
      return acc;
    }, {} as PhotoEffectTargets);
    setSettings((prev) => ({
      ...prev,
      photoTargets: nextTargets,
    }));
  };

  const handleHeaderPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement | null)?.closest('button')) return;
    const panelEl = windowRef.current;
    if (!panelEl) return;

    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const initialOffset = dragOffset;
    const rect = panelEl.getBoundingClientRect();
    const margin = 16;
    const minDx = initialOffset.x + (margin - rect.left);
    const maxDx = initialOffset.x + (window.innerWidth - margin - rect.right);
    const minDy = initialOffset.y + (margin - rect.top);
    const maxDy = initialOffset.y + (window.innerHeight - margin - rect.bottom);

    setIsDragging(true);
    const handlePointerMove = (moveEvent: PointerEvent) => {
      const nextX = Math.min(maxDx, Math.max(minDx, initialOffset.x + (moveEvent.clientX - startX)));
      const nextY = Math.min(maxDy, Math.max(minDy, initialOffset.y + (moveEvent.clientY - startY)));
      setDragOffset({ x: nextX, y: nextY });
    };
    const handlePointerUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
  };

  if (!shouldRenderPanel) {
    return null;
  }

  const activePhotoEffectsCount = [
    settings.photoOutline > 0.05,
    settings.photoGrayscale > 0.005,
    settings.photoCelShade > 0.005,
    settings.photoComic > 0.005,
    settings.photoPrint > 0.005,
  ].filter(Boolean).length;

  const hasCustomPhotoEffects =
    settings.photoOutline !== DEFAULT_PHOTO_OUTLINE ||
    settings.photoOutlineSmoothness !== DEFAULT_PHOTO_OUTLINE_SMOOTHNESS ||
    settings.photoOutlineColor.toLowerCase() !== DEFAULT_PHOTO_OUTLINE_COLOR ||
    settings.photoHeroOutlineColor.toLowerCase() !== DEFAULT_HERO_PHOTO_OUTLINE_COLOR ||
    settings.photoLightHeroOutlineColor.toLowerCase() !== DEFAULT_LIGHT_HERO_PHOTO_OUTLINE_COLOR ||
    settings.photoGrayscale !== DEFAULT_PHOTO_GRAYSCALE ||
    settings.photoCelShade !== DEFAULT_PHOTO_CEL_SHADE ||
    settings.photoComic !== DEFAULT_PHOTO_COMIC ||
    settings.photoPrint !== DEFAULT_PHOTO_PRINT ||
    settings.photoPrintSize !== DEFAULT_PHOTO_PRINT_SIZE;

  const enabledPhotoTargetsCount = PHOTO_EFFECT_TARGET_OPTIONS.filter(
    (option) => settings.photoTargets[option.id],
  ).length;

  const hasCustomShadows =
    settings.shadowIntensity !== DEFAULT_SHADOW_INTENSITY ||
    settings.shadowSpread !== DEFAULT_SHADOW_SPREAD ||
    settings.shadowSmoothness !== DEFAULT_SHADOW_SMOOTHNESS;

  const hasCustomCutoutShadows =
    settings.cutoutShadowIntensity !== DEFAULT_SHADOW_INTENSITY ||
    settings.cutoutShadowSpread !== DEFAULT_SHADOW_SPREAD ||
    settings.cutoutShadowSmoothness !== DEFAULT_SHADOW_SMOOTHNESS;

  const hasCustomIpadThumb =
    settings.thumbTopMaxAngle !== DEFAULT_THUMB_TOP_MAX_ANGLE ||
    settings.thumbBottomMaxAngle !== DEFAULT_THUMB_BOTTOM_MAX_ANGLE;

  const buildShadowSliders = (
    prefix: 'logo' | 'cutout',
    intensity: number,
    spread: number,
    smoothness: number,
  ) => {
    const targetLabel = prefix === 'logo' ? 'Hero SITO logo' : 'Collage cutouts';
    const ariaPrefix = prefix === 'logo' ? 'Logo' : 'Cutout';
    const intensityKey: ShadowSettingKey =
      prefix === 'logo' ? 'shadowIntensity' : 'cutoutShadowIntensity';
    const spreadKey: ShadowSettingKey = prefix === 'logo' ? 'shadowSpread' : 'cutoutShadowSpread';
    const smoothnessKey: ShadowSettingKey =
      prefix === 'logo' ? 'shadowSmoothness' : 'cutoutShadowSmoothness';
    return [
      {
        key: intensityKey,
        label: 'Intensity',
        hint: `${targetLabel} shadow opacity`,
        value: intensity,
        defaultValue: DEFAULT_SHADOW_INTENSITY,
        min: MIN_SHADOW_INTENSITY,
        max: MAX_SHADOW_INTENSITY,
        ariaLabel: `${ariaPrefix} shadow intensity`,
        resetTooltip: `Reset ${ariaPrefix.toLowerCase()} shadow intensity`,
      },
      {
        key: spreadKey,
        label: 'Spread',
        hint: `${targetLabel} shadow offset distance`,
        value: spread,
        defaultValue: DEFAULT_SHADOW_SPREAD,
        min: MIN_SHADOW_SPREAD,
        max: MAX_SHADOW_SPREAD,
        ariaLabel: `${ariaPrefix} shadow spread`,
        resetTooltip: `Reset ${ariaPrefix.toLowerCase()} shadow spread`,
      },
      {
        key: smoothnessKey,
        label: 'Smoothness',
        hint: '0% = sharp edge · 100%+ = soft blur',
        value: smoothness,
        defaultValue: DEFAULT_SHADOW_SMOOTHNESS,
        min: MIN_SHADOW_SMOOTHNESS,
        max: MAX_SHADOW_SMOOTHNESS,
        ariaLabel: `${ariaPrefix} shadow smoothness`,
        resetTooltip: `Reset ${ariaPrefix.toLowerCase()} shadow smoothness`,
      },
    ];
  };

  const shadowSliders = buildShadowSliders(
    'logo',
    settings.shadowIntensity,
    settings.shadowSpread,
    settings.shadowSmoothness,
  );
  const cutoutShadowSliders = buildShadowSliders(
    'cutout',
    settings.cutoutShadowIntensity,
    settings.cutoutShadowSpread,
    settings.cutoutShadowSmoothness,
  );

  const renderShadowSliders = (sliders: ReturnType<typeof buildShadowSliders>) =>
    sliders.map((slider) => (
      <div key={slider.key} className="debug-menu-row debug-menu-row-stack">
        <div className="debug-menu-row-head">
          <div className="debug-menu-meta">
            <span className="debug-menu-label">{slider.label}</span>
            <span className="debug-menu-hint">{slider.hint}</span>
          </div>
          <div className="debug-menu-actions">
            {slider.value !== slider.defaultValue && (
              <button
                type="button"
                onClick={() => handleShadowSettingChange(slider.key, slider.defaultValue)}
                data-tooltip={slider.resetTooltip}
                aria-label={slider.resetTooltip}
                className="debug-fx-icon-action"
              >
                <ResetIcon className="h-3.5 w-3.5" />
              </button>
            )}
            <span className="debug-slider-value" aria-live="polite">
              {Math.round(slider.value * 100)}%
            </span>
          </div>
        </div>
        <input
          type="range"
          min={slider.min}
          max={slider.max}
          step={0.05}
          value={slider.value}
          onChange={(event) => handleShadowSettingChange(slider.key, Number(event.target.value))}
          aria-label={slider.ariaLabel}
          className="debug-slider"
        />
      </div>
    ));

  type OutlineColorSettingKey =
    | 'photoOutlineColor'
    | 'photoHeroOutlineColor'
    | 'photoLightHeroOutlineColor';

  const handleOutlineColorChange = (key: OutlineColorSettingKey, value: string) => {
    hasDirtySettingsRef.current = true;
    const normalized =
      key === 'photoOutlineColor'
        ? normalizePhotoOutlineColor(value)
        : key === 'photoHeroOutlineColor'
          ? normalizeHeroPhotoOutlineColor(value)
          : normalizeLightHeroPhotoOutlineColor(value);
    setSettings((prev) => ({ ...prev, [key]: normalized }));
  };

  const outlineColorRows: Array<{
    key: OutlineColorSettingKey;
    label: string;
    hint: string;
    value: string;
    defaultValue: string;
    presetsAriaLabel: string;
    pickerAriaLabel: string;
    resetLabel: string;
  }> = [
    {
      key: 'photoOutlineColor',
      label: 'Outline colour',
      hint: 'Sticker contour colour around cutouts',
      value: settings.photoOutlineColor,
      defaultValue: DEFAULT_PHOTO_OUTLINE_COLOR,
      presetsAriaLabel: 'Outline colour presets',
      pickerAriaLabel: 'Custom outline colour',
      resetLabel: 'Reset outline colour',
    },
    {
      key: 'photoHeroOutlineColor',
      label: 'Hero outline colour',
      hint: 'Sticker contour on dark-mode hero cutouts',
      value: settings.photoHeroOutlineColor,
      defaultValue: DEFAULT_HERO_PHOTO_OUTLINE_COLOR,
      presetsAriaLabel: 'Hero outline colour presets',
      pickerAriaLabel: 'Custom hero outline colour',
      resetLabel: 'Reset hero outline colour',
    },
    {
      key: 'photoLightHeroOutlineColor',
      label: 'Hero outline (light)',
      hint: 'Sticker contour on light-mode hero cutouts',
      value: settings.photoLightHeroOutlineColor,
      defaultValue: DEFAULT_LIGHT_HERO_PHOTO_OUTLINE_COLOR,
      presetsAriaLabel: 'Light-mode hero outline colour presets',
      pickerAriaLabel: 'Custom light-mode hero outline colour',
      resetLabel: 'Reset light-mode hero outline colour',
    },
  ];

  const renderPhotoEffectsCard = (targetId?: PhotoEffectTargetId) => {
    const targetOption = targetId
      ? PHOTO_EFFECT_TARGET_OPTIONS.find((option) => option.id === targetId)
      : undefined;
    const targetEnabled = targetId ? settings.photoTargets[targetId] : undefined;

    return (
      <DebugGroupCard
        id="photoEffects"
        title="Photo Effects"
        icon={<ImagePlaceholderIcon className="h-3.5 w-3.5 text-blue-600" />}
        badge={
          targetId
            ? targetEnabled
              ? 'On'
              : 'Off'
            : activePhotoEffectsCount > 0
              ? `${activePhotoEffectsCount} on`
              : 'Off'
        }
        badgeActive={targetId ? Boolean(targetEnabled) : activePhotoEffectsCount > 0}
        isOpen={openGroups.photoEffects}
        onToggle={handleToggleGroup}
        headerAction={
          hasCustomPhotoEffects ? (
            <button
              type="button"
              onClick={handleResetPhotoEffects}
              data-tooltip="Reset photo effects"
              aria-label="Reset all photo effects"
              className="debug-fx-icon-action"
            >
              <ResetIcon className="h-3.5 w-3.5" />
            </button>
          ) : undefined
        }
      >
        {targetId && targetOption && (
          <div className="debug-menu-row">
            <div className="debug-menu-meta">
              <span className="debug-menu-label">Apply to this element</span>
              <span className="debug-menu-hint">{targetOption.label}</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(targetEnabled)}
              aria-label={`Toggle ${targetOption.label} photo effects`}
              onClick={() => handleTogglePhotoTarget(targetId)}
              className={`debug-switch debug-switch-sm ${
                targetEnabled ? 'debug-switch-on' : ''
              }`.trim()}
            >
              <span className="debug-switch-thumb" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="debug-menu-row debug-menu-row-stack">
          <div className="debug-menu-row-head">
            <div className="debug-menu-meta">
              <span className="debug-menu-label">Outline</span>
              <span className="debug-menu-hint">Sticker contour thickness around cutouts</span>
            </div>
            <div className="debug-menu-actions">
              {settings.photoOutline !== DEFAULT_PHOTO_OUTLINE && (
                <button
                  type="button"
                  onClick={() => handlePhotoOutlineChange(DEFAULT_PHOTO_OUTLINE)}
                  data-tooltip="Reset outline"
                  aria-label="Reset photo outline"
                  className="debug-fx-icon-action"
                >
                  <ResetIcon className="h-3.5 w-3.5" />
                </button>
              )}
              <span className="debug-slider-value" aria-live="polite">
                {settings.photoOutline.toFixed(1)}px
              </span>
            </div>
          </div>
          <input
            type="range"
            min={MIN_PHOTO_OUTLINE}
            max={MAX_PHOTO_OUTLINE}
            step={0.5}
            value={settings.photoOutline}
            onChange={(event) => handlePhotoOutlineChange(Number(event.target.value))}
            aria-label="Photo outline"
            className="debug-slider"
          />
        </div>

        <div className="debug-menu-row debug-menu-row-stack">
          <div className="debug-menu-row-head">
            <div className="debug-menu-meta">
              <span className="debug-menu-label">Outline smoothness</span>
              <span className="debug-menu-hint">
                0% = straight scissor-cut edges · 100% = smooth contour
              </span>
            </div>
            <div className="debug-menu-actions">
              {settings.photoOutlineSmoothness !== DEFAULT_PHOTO_OUTLINE_SMOOTHNESS && (
                <button
                  type="button"
                  onClick={() =>
                    handlePhotoOutlineSmoothnessChange(DEFAULT_PHOTO_OUTLINE_SMOOTHNESS)
                  }
                  data-tooltip="Reset outline smoothness"
                  aria-label="Reset photo outline smoothness"
                  className="debug-fx-icon-action"
                >
                  <ResetIcon className="h-3.5 w-3.5" />
                </button>
              )}
              <span className="debug-slider-value" aria-live="polite">
                {settings.photoOutlineSmoothness === 0
                  ? '0% Scissor'
                  : `${Math.round(settings.photoOutlineSmoothness * 100)}%`}
              </span>
            </div>
          </div>
          <input
            type="range"
            min={MIN_PHOTO_OUTLINE_SMOOTHNESS}
            max={MAX_PHOTO_OUTLINE_SMOOTHNESS}
            step={0.02}
            value={settings.photoOutlineSmoothness}
            onChange={(event) =>
              handlePhotoOutlineSmoothnessChange(Number(event.target.value))
            }
            aria-label="Photo outline smoothness"
            className="debug-slider"
          />
        </div>

        {outlineColorRows.map((row) => (
          <div key={row.key} className="debug-menu-row debug-menu-row-stack">
            <div className="debug-menu-row-head">
              <div className="debug-menu-meta">
                <span className="debug-menu-label">{row.label}</span>
                <span className="debug-menu-hint">{row.hint}</span>
              </div>
              <span className="debug-slider-value" aria-live="polite">
                {row.value.toUpperCase()}
              </span>
            </div>
            <div className="debug-accent-controls">
              <div
                className="debug-accent-swatches"
                role="group"
                aria-label={row.presetsAriaLabel}
              >
                {PHOTO_OUTLINE_COLOR_PRESETS.map((preset) => {
                  const isSelected =
                    row.value.toLowerCase() === preset.value.toLowerCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleOutlineColorChange(row.key, preset.value)}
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
                  value={row.value}
                  onChange={(event) => handleOutlineColorChange(row.key, event.target.value)}
                  aria-label={row.pickerAriaLabel}
                  className="debug-accent-picker"
                />
                {row.value.toLowerCase() !== row.defaultValue && (
                  <button
                    type="button"
                    onClick={() => handleOutlineColorChange(row.key, row.defaultValue)}
                    data-tooltip={row.resetLabel}
                    aria-label={row.resetLabel}
                    className="debug-fx-icon-action"
                  >
                    <ResetIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}

        <div className="debug-menu-row debug-menu-row-stack">
          <div className="debug-menu-row-head">
            <div className="debug-menu-meta">
              <span className="debug-menu-label">Grayscale</span>
              <span className="debug-menu-hint">Desaturate cutouts to monochrome</span>
            </div>
            <div className="debug-menu-actions">
              {settings.photoGrayscale !== DEFAULT_PHOTO_GRAYSCALE && (
                <button
                  type="button"
                  onClick={() => handlePhotoGrayscaleChange(DEFAULT_PHOTO_GRAYSCALE)}
                  data-tooltip="Reset grayscale"
                  aria-label="Reset photo grayscale"
                  className="debug-fx-icon-action"
                >
                  <ResetIcon className="h-3.5 w-3.5" />
                </button>
              )}
              <span className="debug-slider-value" aria-live="polite">
                {Math.round(settings.photoGrayscale * 100)}%
              </span>
            </div>
          </div>
          <input
            type="range"
            min={MIN_PHOTO_GRAYSCALE}
            max={MAX_PHOTO_GRAYSCALE}
            step={0.02}
            value={settings.photoGrayscale}
            onChange={(event) => handlePhotoGrayscaleChange(Number(event.target.value))}
            aria-label="Photo grayscale"
            className="debug-slider"
          />
        </div>

        <div className="debug-menu-row debug-menu-row-stack">
          <div className="debug-menu-row-head">
            <div className="debug-menu-meta">
              <span className="debug-menu-label">Cel-shade</span>
              <span className="debug-menu-hint">Stepped tonal shading bands</span>
            </div>
            <div className="debug-menu-actions">
              {settings.photoCelShade !== DEFAULT_PHOTO_CEL_SHADE && (
                <button
                  type="button"
                  onClick={() => handlePhotoCelShadeChange(DEFAULT_PHOTO_CEL_SHADE)}
                  data-tooltip="Reset cel-shade"
                  aria-label="Reset photo cel-shade"
                  className="debug-fx-icon-action"
                >
                  <ResetIcon className="h-3.5 w-3.5" />
                </button>
              )}
              <span className="debug-slider-value" aria-live="polite">
                {Math.round(settings.photoCelShade * 100)}%
              </span>
            </div>
          </div>
          <input
            type="range"
            min={MIN_PHOTO_CEL_SHADE}
            max={MAX_PHOTO_CEL_SHADE}
            step={0.02}
            value={settings.photoCelShade}
            onChange={(event) => handlePhotoCelShadeChange(Number(event.target.value))}
            aria-label="Photo cel-shade"
            className="debug-slider"
          />
        </div>

        <div className="debug-menu-row debug-menu-row-stack">
          <div className="debug-menu-row-head">
            <div className="debug-menu-meta">
              <span className="debug-menu-label">Comic effect</span>
              <span className="debug-menu-hint">Black halftone shading dots</span>
            </div>
            <div className="debug-menu-actions">
              {settings.photoComic !== DEFAULT_PHOTO_COMIC && (
                <button
                  type="button"
                  onClick={() => handlePhotoComicChange(DEFAULT_PHOTO_COMIC)}
                  data-tooltip="Reset comic effect"
                  aria-label="Reset photo comic effect"
                  className="debug-fx-icon-action"
                >
                  <ResetIcon className="h-3.5 w-3.5" />
                </button>
              )}
              <span className="debug-slider-value" aria-live="polite">
                {Math.round(settings.photoComic * 100)}%
              </span>
            </div>
          </div>
          <input
            type="range"
            min={MIN_PHOTO_COMIC}
            max={MAX_PHOTO_COMIC}
            step={0.02}
            value={settings.photoComic}
            onChange={(event) => handlePhotoComicChange(Number(event.target.value))}
            aria-label="Photo comic effect"
            className="debug-slider"
          />
        </div>

        <div className="debug-menu-row debug-menu-row-stack">
          <div className="debug-menu-row-head">
            <div className="debug-menu-meta">
              <span className="debug-menu-label">Print effect</span>
              <span className="debug-menu-hint">Colorful CMYK print dots up close</span>
            </div>
            <div className="debug-menu-actions">
              {settings.photoPrint !== DEFAULT_PHOTO_PRINT && (
                <button
                  type="button"
                  onClick={() => handlePhotoPrintChange(DEFAULT_PHOTO_PRINT)}
                  data-tooltip="Reset print effect"
                  aria-label="Reset photo print effect"
                  className="debug-fx-icon-action"
                >
                  <ResetIcon className="h-3.5 w-3.5" />
                </button>
              )}
              <span className="debug-slider-value" aria-live="polite">
                {Math.round(settings.photoPrint * 100)}%
              </span>
            </div>
          </div>
          <input
            type="range"
            min={MIN_PHOTO_PRINT}
            max={MAX_PHOTO_PRINT}
            step={0.02}
            value={settings.photoPrint}
            onChange={(event) => handlePhotoPrintChange(Number(event.target.value))}
            aria-label="Photo print effect"
            className="debug-slider"
          />
        </div>

        <div className="debug-menu-row debug-menu-row-stack">
          <div className="debug-menu-row-head">
            <div className="debug-menu-meta">
              <span className="debug-menu-label">Print effect size</span>
              <span className="debug-menu-hint">Spacing &amp; size of the CMYK print dots</span>
            </div>
            <div className="debug-menu-actions">
              {settings.photoPrintSize !== DEFAULT_PHOTO_PRINT_SIZE && (
                <button
                  type="button"
                  onClick={() => handlePhotoPrintSizeChange(DEFAULT_PHOTO_PRINT_SIZE)}
                  data-tooltip="Reset print effect size"
                  aria-label="Reset photo print effect size"
                  className="debug-fx-icon-action"
                >
                  <ResetIcon className="h-3.5 w-3.5" />
                </button>
              )}
              <span className="debug-slider-value" aria-live="polite">
                {settings.photoPrintSize.toFixed(2)}×
              </span>
            </div>
          </div>
          <input
            type="range"
            min={MIN_PHOTO_PRINT_SIZE}
            max={MAX_PHOTO_PRINT_SIZE}
            step={0.05}
            value={settings.photoPrintSize}
            onChange={(event) => handlePhotoPrintSizeChange(Number(event.target.value))}
            aria-label="Photo print effect size"
            className="debug-slider"
          />
        </div>
      </DebugGroupCard>
    );
  };

  const renderTicketColorControls = () => {
    const resolvedTicketColor = resolveThemeTicketColor(settings.ticketColor, settings.theme);
    const defaultThemeTicketColor =
      settings.theme === 'light' ? DEFAULT_LIGHT_TICKET_COLOR : DEFAULT_TICKET_COLOR;
    const ticketPresets =
      settings.theme === 'light' ? LIGHT_TICKET_COLOR_PRESETS : TICKET_COLOR_PRESETS;
    return (
      <div className="debug-menu-row debug-menu-row-stack">
        <div className="debug-menu-row-head">
          <div className="debug-menu-meta">
            <span className="debug-menu-label">Ticket colour</span>
            <span className="debug-menu-hint">Tickets &amp; App Store buttons</span>
          </div>
          <span className="debug-slider-value" aria-live="polite">
            {resolvedTicketColor.toUpperCase()}
          </span>
        </div>
        <div className="debug-accent-controls">
          <div className="debug-accent-swatches" role="group" aria-label="Ticket colour presets">
            {ticketPresets.map((preset) => {
              const isSelected =
                resolvedTicketColor.toLowerCase() === preset.value.toLowerCase();
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSetTicketColor(preset.value)}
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
              value={resolvedTicketColor}
              onChange={(event) => handleSetTicketColor(event.target.value)}
              aria-label="Custom ticket colour"
              className="debug-accent-picker"
            />
            {resolvedTicketColor.toLowerCase() !== defaultThemeTicketColor && (
              <button
                type="button"
                onClick={() => handleSetTicketColor(defaultThemeTicketColor)}
                data-tooltip="Reset ticket colour"
                aria-label="Reset ticket colour"
                className="debug-fx-icon-action"
              >
                <ResetIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderTicketTitleColorControls = () => (
    <div className="debug-menu-row debug-menu-row-stack">
      <div className="debug-menu-row-head">
        <div className="debug-menu-meta">
          <span className="debug-menu-label">Ticket title (light)</span>
          <span className="debug-menu-hint">
            Hero &amp; pricing ticket title colour in light mode
          </span>
        </div>
        <span className="debug-slider-value" aria-live="polite">
          {settings.lightTicketTitleColor.toUpperCase()}
        </span>
      </div>
      <div className="debug-accent-controls">
        <div
          className="debug-accent-swatches"
          role="group"
          aria-label="Light-mode ticket title colour presets"
        >
          {LIGHT_TICKET_TITLE_COLOR_PRESETS.map((preset) => {
            const isSelected =
              settings.lightTicketTitleColor.toLowerCase() === preset.value.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSetLightTicketTitleColor(preset.value)}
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
            value={settings.lightTicketTitleColor}
            onChange={(event) => handleSetLightTicketTitleColor(event.target.value)}
            aria-label="Custom light-mode ticket title colour"
            className="debug-accent-picker"
          />
          {settings.lightTicketTitleColor.toLowerCase() !== DEFAULT_LIGHT_TICKET_TITLE_COLOR && (
            <button
              type="button"
              onClick={() => handleSetLightTicketTitleColor(DEFAULT_LIGHT_TICKET_TITLE_COLOR)}
              data-tooltip="Reset ticket title colour"
              aria-label="Reset light-mode ticket title colour"
              className="debug-fx-icon-action"
            >
              <ResetIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const renderWorkspaceCard = () => (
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
            <span className="debug-menu-label">History edge softness</span>
            <span className="debug-menu-hint">Top &amp; bottom scroll fade on history lists</span>
          </div>
          <div className="debug-menu-actions">
            {settings.historyEdgeSoftness !== DEFAULT_HISTORY_EDGE_SOFTNESS && (
              <button
                type="button"
                onClick={() => handleHistoryEdgeSoftnessChange(DEFAULT_HISTORY_EDGE_SOFTNESS)}
                data-tooltip="Reset history edge softness"
                aria-label="Reset history edge softness"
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
          onChange={(event) => handleHistoryEdgeSoftnessChange(Number(event.target.value))}
          aria-label="History edge softness"
          className="debug-slider"
        />
      </div>

      {(
        [
          {
            key: 'lineThick' as const,
            label: 'Line · Thick',
            hint: 'Selected options, selected history & focus rings (matches icons)',
            value: settings.lineThick,
            defaultValue: DEFAULT_LINE_THICK,
          },
          {
            key: 'lineMedium' as const,
            label: 'Line · Medium',
            hint: 'Answer options, buttons, flag rings & section lines',
            value: settings.lineMedium,
            defaultValue: DEFAULT_LINE_MEDIUM,
          },
          {
            key: 'lineLight' as const,
            label: 'Line · Light',
            hint: 'Cards, history items, stat tracks & subtle dividers',
            value: settings.lineLight,
            defaultValue: DEFAULT_LINE_LIGHT,
          },
        ] as const
      ).map((tier) => (
        <div key={tier.key} className="debug-menu-row debug-menu-row-stack">
          <div className="debug-menu-row-head">
            <div className="debug-menu-meta">
              <span className="debug-menu-label">{tier.label}</span>
              <span className="debug-menu-hint">{tier.hint}</span>
            </div>
            <div className="debug-menu-actions">
              {tier.value !== tier.defaultValue && (
                <button
                  type="button"
                  onClick={() => handleLineTierChange(tier.key, tier.defaultValue)}
                  data-tooltip={`Reset ${tier.label.toLowerCase()}`}
                  aria-label={`Reset ${tier.label.toLowerCase()}`}
                  className="debug-fx-icon-action"
                >
                  <ResetIcon className="h-3.5 w-3.5" />
                </button>
              )}
              <span className="debug-slider-value" aria-live="polite">
                {tier.value}px
              </span>
            </div>
          </div>
          <input
            type="range"
            min={MIN_LINE_WIDTH}
            max={MAX_LINE_WIDTH}
            step={0.25}
            value={tier.value}
            onChange={(event) => handleLineTierChange(tier.key, Number(event.target.value))}
            aria-label={tier.label}
            className="debug-slider"
          />
        </div>
      ))}

      {renderTicketTitleColorControls()}
    </DebugGroupCard>
  );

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

              {renderTicketColorControls()}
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

              {renderPhotoEffectsCard()}

              <DebugGroupCard
                id="photoTargets"
                title="Photo Targets"
                icon={<SparklesIcon className="h-3.5 w-3.5 text-blue-600" />}
                badge={`${enabledPhotoTargetsCount} / ${PHOTO_EFFECT_TARGET_OPTIONS.length}`}
                badgeActive={enabledPhotoTargetsCount > 0}
                isOpen={openGroups.photoTargets}
                onToggle={handleToggleGroup}
              >
                <div className="debug-target-toolbar">
                  <span className="debug-menu-hint">Select elements to apply effects to</span>
                  <div className="debug-target-actions">
                    <button
                      type="button"
                      onClick={() => handleSetPhotoTargetPreset('all')}
                      className="debug-mini-btn"
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetPhotoTargetPreset('color')}
                      className="debug-mini-btn"
                    >
                      Color only
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetPhotoTargetPreset('none')}
                      className="debug-mini-btn"
                    >
                      None
                    </button>
                  </div>
                </div>

                <div className="debug-target-list" role="group" aria-label="Photo effect targets">
                  {PHOTO_EFFECT_TARGET_OPTIONS.map((option) => {
                    const enabled = settings.photoTargets[option.id];
                    return (
                      <div key={option.id} className="debug-target-row">
                        <div className="debug-target-meta">
                          <span className="debug-target-group">{option.group}</span>
                          <span className="debug-target-name">{option.label}</span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`Toggle ${option.label} photo effects`}
                          onClick={() => handleTogglePhotoTarget(option.id)}
                          className={`debug-switch debug-switch-sm ${
                            enabled ? 'debug-switch-on' : ''
                          }`.trim()}
                        >
                          <span className="debug-switch-thumb" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </DebugGroupCard>

              <DebugGroupCard
                id="shadows"
                title="Logo Shadow"
                icon={<SlidersIcon className="h-3.5 w-3.5 text-blue-600" />}
                badge={hasCustomShadows ? 'Custom' : 'Default'}
                badgeActive={hasCustomShadows}
                isOpen={openGroups.shadows}
                onToggle={handleToggleGroup}
                headerAction={
                  hasCustomShadows ? (
                    <button
                      type="button"
                      onClick={handleResetLogoShadows}
                      data-tooltip="Reset logo shadow"
                      aria-label="Reset logo shadow settings"
                      className="debug-fx-icon-action"
                    >
                      <ResetIcon className="h-3.5 w-3.5" />
                    </button>
                  ) : undefined
                }
              >
                {renderShadowSliders(shadowSliders)}
              </DebugGroupCard>

              <DebugGroupCard
                id="cutoutShadows"
                title="Cutout Shadow"
                icon={<SlidersIcon className="h-3.5 w-3.5 text-blue-600" />}
                badge={hasCustomCutoutShadows ? 'Custom' : 'Default'}
                badgeActive={hasCustomCutoutShadows}
                isOpen={openGroups.cutoutShadows}
                onToggle={handleToggleGroup}
                headerAction={
                  hasCustomCutoutShadows ? (
                    <button
                      type="button"
                      onClick={handleResetCutoutShadows}
                      data-tooltip="Reset cutout shadow"
                      aria-label="Reset cutout shadow settings"
                      className="debug-fx-icon-action"
                    >
                      <ResetIcon className="h-3.5 w-3.5" />
                    </button>
                  ) : undefined
                }
              >
                {renderShadowSliders(cutoutShadowSliders)}
              </DebugGroupCard>

              {renderWorkspaceCard()}

              <DebugGroupCard
                id="ipadThumb"
                title="iPad Thumb"
                icon={<SlidersIcon className="h-3.5 w-3.5 text-blue-600" />}
                badge={hasCustomIpadThumb ? 'Custom' : 'Default'}
                badgeActive={hasCustomIpadThumb}
                isOpen={openGroups.ipadThumb}
                onToggle={handleToggleGroup}
                headerAction={
                  hasCustomIpadThumb ? (
                    <button
                      type="button"
                      onClick={handleResetIpadThumb}
                      data-tooltip="Reset iPad thumb angles"
                      aria-label="Reset iPad thumb angles"
                      className="debug-fx-icon-action"
                    >
                      <ResetIcon className="h-3.5 w-3.5" />
                    </button>
                  ) : undefined
                }
              >
                <div className="debug-menu-row debug-menu-row-stack">
                  <div className="debug-menu-row-head">
                    <div className="debug-menu-meta">
                      <span className="debug-menu-label">Top max angle</span>
                      <span className="debug-menu-hint">Max upward tilt away from the iPad</span>
                    </div>
                    <div className="debug-menu-actions">
                      {settings.thumbTopMaxAngle !== DEFAULT_THUMB_TOP_MAX_ANGLE && (
                        <button
                          type="button"
                          onClick={() => handleThumbTopMaxAngleChange(DEFAULT_THUMB_TOP_MAX_ANGLE)}
                          data-tooltip="Reset top max angle"
                          aria-label="Reset thumb top max angle"
                          className="debug-fx-icon-action"
                        >
                          <ResetIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <span className="debug-slider-value" aria-live="polite">
                        {settings.thumbTopMaxAngle % 1 === 0
                          ? `${settings.thumbTopMaxAngle}°`
                          : `${settings.thumbTopMaxAngle.toFixed(1)}°`}
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={MIN_THUMB_TOP_MAX_ANGLE}
                    max={MAX_THUMB_TOP_MAX_ANGLE}
                    step={1}
                    value={settings.thumbTopMaxAngle}
                    onChange={(event) => handleThumbTopMaxAngleChange(Number(event.target.value))}
                    aria-label="Thumb top max angle"
                    className="debug-slider"
                  />
                </div>

                <div className="debug-menu-row debug-menu-row-stack">
                  <div className="debug-menu-row-head">
                    <div className="debug-menu-meta">
                      <span className="debug-menu-label">Bottom max angle</span>
                      <span className="debug-menu-hint">Max downward tilt toward the iPad</span>
                    </div>
                    <div className="debug-menu-actions">
                      {settings.thumbBottomMaxAngle !== DEFAULT_THUMB_BOTTOM_MAX_ANGLE && (
                        <button
                          type="button"
                          onClick={() =>
                            handleThumbBottomMaxAngleChange(DEFAULT_THUMB_BOTTOM_MAX_ANGLE)
                          }
                          data-tooltip="Reset bottom max angle"
                          aria-label="Reset thumb bottom max angle"
                          className="debug-fx-icon-action"
                        >
                          <ResetIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <span className="debug-slider-value" aria-live="polite">
                        {settings.thumbBottomMaxAngle % 1 === 0
                          ? `${settings.thumbBottomMaxAngle}°`
                          : `${settings.thumbBottomMaxAngle.toFixed(1)}°`}
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={MIN_THUMB_BOTTOM_MAX_ANGLE}
                    max={MAX_THUMB_BOTTOM_MAX_ANGLE}
                    step={1}
                    value={settings.thumbBottomMaxAngle}
                    onChange={(event) =>
                      handleThumbBottomMaxAngleChange(Number(event.target.value))
                    }
                    aria-label="Thumb bottom max angle"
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
                      Show Notes button instead of question editor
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
