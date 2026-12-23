import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { SchoolDefinition, SchoolId } from '../../types.ts';
import { JlfukLogo, LfukCompactLogo, UpjsLogo } from '../home/SchoolLogos.tsx';
import { SchoolIcon } from './Icons.tsx';

const SWITCHER_SCHOOL_IDS: ReadonlySet<SchoolId> = new Set(['lfuk', 'jlfuk', 'upjs']);

interface SchoolBrandBadgeProps {
  school: SchoolDefinition;
  schools: SchoolDefinition[];
  onSelectSchool: (schoolId: SchoolId) => void;
}

function renderSchoolLogo(schoolId: SchoolId) {
  switch (schoolId) {
    case 'lfuk':
      return <LfukCompactLogo className="topbar-school-logo topbar-school-logo-lfuk" />;
    case 'jlfuk':
      return <JlfukLogo className="topbar-school-logo topbar-school-logo-seal" />;
    case 'upjs':
      return <UpjsLogo className="topbar-school-logo topbar-school-logo-seal topbar-school-logo-upjs" />;
    default:
      return <SchoolIcon className="topbar-school-logo" />;
  }
}

export const SchoolBrandBadge = memo(function SchoolBrandBadge({
  school,
  schools,
  onSelectSchool,
}: SchoolBrandBadgeProps) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const focusRafRef = useRef<number | null>(null);

  const otherSchools = useMemo(
    () =>
      schools.filter(
        (item) => SWITCHER_SCHOOL_IDS.has(item.id) && item.id !== school.id,
      ),
    [school.id, schools],
  );

  const enabledIndices = useMemo(
    () =>
      otherSchools.reduce<number[]>((acc, item, index) => {
        if (item.status === 'available') {
          acc.push(index);
        }
        return acc;
      }, []),
    [otherSchools],
  );

  const focusEnabledAt = useCallback(
    (position: number) => {
      if (enabledIndices.length === 0) return;
      const bounded = (position + enabledIndices.length) % enabledIndices.length;
      const optionIndex = enabledIndices[bounded];
      optionRefs.current[optionIndex]?.focus();
    },
    [enabledIndices],
  );

  useEffect(() => {
    if (!isOpen) {
      if (focusRafRef.current !== null) {
        window.cancelAnimationFrame(focusRafRef.current);
        focusRafRef.current = null;
      }
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      if (focusRafRef.current !== null) {
        window.cancelAnimationFrame(focusRafRef.current);
        focusRafRef.current = null;
      }
    };
  }, [isOpen]);

  const handleChooseSchool = (candidate: SchoolDefinition) => {
    if (candidate.status !== 'available') {
      return;
    }
    onSelectSchool(candidate.id);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (enabledIndices.length === 0) return;
      setIsOpen(true);
      if (focusRafRef.current !== null) {
        window.cancelAnimationFrame(focusRafRef.current);
      }
      const targetPos = event.key === 'ArrowUp' ? enabledIndices.length - 1 : 0;
      focusRafRef.current = window.requestAnimationFrame(() => {
        focusRafRef.current = null;
        focusEnabledAt(targetPos);
      });
    }
  };

  const handleOptionKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    optionIndex: number,
  ) => {
    const pos = enabledIndices.indexOf(optionIndex);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusEnabledAt(pos === -1 ? 0 : pos + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusEnabledAt(pos === -1 ? enabledIndices.length - 1 : pos - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusEnabledAt(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusEnabledAt(enabledIndices.length - 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setIsOpen(false);
      triggerRef.current?.focus();
    } else if (event.key === 'Tab') {
      setIsOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="school-switcher">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className={`topbar-school-well cursor-pointer ${
          isOpen ? 'topbar-school-well-open' : ''
        }`.trim()}
        data-tooltip={isOpen ? undefined : school.name}
        data-tooltip-placement="bottom"
        aria-label={`Change school (${school.fullName})`}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        {renderSchoolLogo(school.id)}
      </button>

      <div
        className={`school-switcher-tray ${isOpen ? 'school-switcher-tray-open' : ''}`.trim()}
        role="listbox"
        aria-label="Available schools"
        inert={!isOpen}
        aria-hidden={!isOpen}
      >
        {otherSchools.map((candidate, index) => {
          const isAvailable = candidate.status === 'available';
          const reverseIndex = otherSchools.length - 1 - index;
          return (
            <button
              key={candidate.id}
              ref={(el) => {
                optionRefs.current[index] = el;
              }}
              type="button"
              role="option"
              aria-selected={false}
              aria-disabled={!isAvailable}
              tabIndex={isOpen && isAvailable ? 0 : -1}
              onClick={() => handleChooseSchool(candidate)}
              onKeyDown={(event) => handleOptionKeyDown(event, index)}
              data-tooltip={
                isAvailable ? candidate.name : `${candidate.name} · Coming soon`
              }
              data-tooltip-placement="bottom"
              aria-label={
                isAvailable
                  ? `Switch to ${candidate.fullName}`
                  : `${candidate.fullName} (coming soon)`
              }
              style={
                {
                  '--school-idx': index,
                  '--school-reverse-idx': reverseIndex,
                } as CSSProperties
              }
              className={`school-switcher-option ${
                isAvailable ? 'cursor-pointer' : 'school-switcher-option-soon cursor-default'
              }`.trim()}
            >
              {renderSchoolLogo(candidate.id)}
            </button>
          );
        })}
      </div>
    </div>
  );
});
