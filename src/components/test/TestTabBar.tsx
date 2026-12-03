import { memo, type ReactNode } from 'react';

export interface TestTabOption {
  id: string;
  label: string;
  badge?: ReactNode;
  icon?: ReactNode;
  hideBadgeWhenInactive?: boolean;
}

interface TestTabBarProps {
  tabs: TestTabOption[];
  activeTabId: string;
  onSelectTab?: (id: string) => void;
  variant?: 'default' | 'presets';
}

const FILLET_FILL_PATH = 'M 0 0 L 0.5 0 L 0.5 1 A 5.5 5.5 0 0 0 6 6.5 L 6 9 L 0 9 Z';
const FILLET_BORDER_PATH = 'M 0.5 0 L 0.5 1 A 5.5 5.5 0 0 0 6 6.5';
const FILLET_SPECULAR_PATH = 'M 0.5 2 A 5.5 5.5 0 0 0 6 7.5';

function TestTabFillet({ side, tabId }: { side: 'left' | 'right'; tabId: string }) {
  const gradientId = `test-tab-fillet-spec-${tabId}-${side}`;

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
    </span>
  );
}

export const TestTabBar = memo(function TestTabBar({
  tabs,
  activeTabId,
  onSelectTab,
  variant = 'default',
}: TestTabBarProps) {
  const isPresetVariant = variant === 'presets';
  const selectorClasses = ['subject-selector'];
  if (tabs.length === 1) {
    selectorClasses.push('test-tab-selector-single');
  }
  if (isPresetVariant) {
    selectorClasses.push('test-preset-tab-selector');
  }

  return (
    <div className={selectorClasses.join(' ')}>
      {tabs.map((tab) => {
        const isSelected = tab.id === activeTabId;
        const isInteractive = Boolean(onSelectTab && (tabs.length > 1 || !isSelected));
        const hideBadge = Boolean(tab.hideBadgeWhenInactive && !isSelected);

        return (
          <div
            key={tab.id}
            className={`subject-tab ${isSelected ? 'subject-tab-active' : 'subject-tab-inactive'}`}
          >
            <TestTabFillet side="left" tabId={tab.id} />
            <TestTabFillet side="right" tabId={tab.id} />
            <span className="subject-tab-clip">
              <span className="subject-tab-surface">
                <span className="subject-tab-surface-hover" aria-hidden="true" />
                <span className="subject-tab-surface-active" aria-hidden="true" />
                {isInteractive ? (
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectTab?.(tab.id)}
                    className="subject-tab-button"
                  >
                    <span className="sr-only">
                      {tab.label}
                    </span>
                  </button>
                ) : null}

                {tab.icon && (
                  <span
                    className="test-tab-icon test-tab-icon-visible"
                    aria-hidden="true"
                  >
                    <span className="test-tab-icon-inner">{tab.icon}</span>
                  </span>
                )}

                <span className="subject-tab-title" aria-hidden={isInteractive}>
                  {tab.label}
                </span>

                {tab.badge !== undefined && (
                  <span
                    className={`subject-tab-number ${
                      hideBadge
                        ? 'subject-tab-number-hidden'
                        : isSelected
                          ? 'subject-tab-number-visible'
                          : 'test-tab-badge-muted'
                    }`}
                    aria-hidden={hideBadge}
                  >
                    {tab.badge}
                  </span>
                )}
              </span>
            </span>
            <span className="subject-tab-seam" aria-hidden="true" />
          </div>
        );
      })}
    </div>
  );
});
