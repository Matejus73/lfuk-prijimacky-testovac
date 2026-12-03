import { memo, type ReactNode, useId } from 'react';
import { useMotionClass } from '../../utils/useAnimationHelpers.ts';
import { useListboxDropdown } from '../../utils/useListboxDropdown.ts';
import { ChevronDownIcon, SearchIcon } from '../common/Icons.tsx';

export interface TestSideFilterOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

interface TestSideSearchBarProps {
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  searchLabel?: string;
  hideSearch?: boolean;
  options: readonly TestSideFilterOption[];
  selectedValue: string;
  onSelectValue: (value: string) => void;
  filterLabel: string;
}

export const TestSideSearchBar = memo(function TestSideSearchBar({
  searchQuery = '',
  onSearchChange,
  searchLabel = 'Search',
  hideSearch = false,
  options,
  selectedValue,
  onSelectValue,
  filterLabel,
}: TestSideSearchBarProps) {
  const searchInputId = useId();
  const triggerId = useId();

  const selectedOption = options.find((option) => option.value === selectedValue) ?? options[0];
  const selectedIndex = Math.max(
    options.findIndex((option) => option.value === selectedValue),
    0,
  );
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
    optionCount: options.length,
    selectedIndex,
  });

  const handleSelectOption = (value: string) => {
    onSelectValue(value);
    closeAndFocusTrigger();
  };

  return (
    <div
      className={`history-search-bar flex items-center gap-2 ${
        hideSearch ? 'history-search-bar-sort-only justify-end' : ''
      }`}
    >
      <div
        className={`search-field-morph-slot ${
          hideSearch ? 'search-field-morph-slot-hidden' : ''
        }`.trim()}
        inert={hideSearch}
        aria-hidden={hideSearch}
      >
        <div className="search-field-morph-slot-inner">
          <label htmlFor={searchInputId} className="search-field relative block min-w-0 w-full">
            <span className="sr-only">{searchLabel}</span>
            <span
              className="search-field-icon pointer-events-none absolute inset-y-0 left-1 flex items-center"
              aria-hidden="true"
            >
              <SearchIcon className="h-4 w-4" />
            </span>
            <input
              id={searchInputId}
              type="search"
              lang="sk"
              spellCheck={false}
              disabled={hideSearch}
              value={searchQuery}
              onChange={(event) => onSearchChange?.(event.target.value)}
              aria-label={searchLabel}
              className="search-line-input h-9 w-full pl-7 pr-2 text-sm text-gray-900"
            />
          </label>
        </div>
      </div>

      <div ref={dropdownRef} className="relative shrink-0">
        <button
          ref={triggerRef}
          id={triggerId}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-label={`${filterLabel}: ${selectedOption.label}`}
          onClick={toggleOpen}
          onKeyDown={handleTriggerKeyDown}
          className="sort-trigger flex h-9 cursor-pointer items-center gap-1.5 px-1.5 text-xs font-medium"
        >
          <span className={`flex items-center gap-1.5 ${selectedLabelMotionClass}`.trim()}>
            {selectedOption.icon}
            <span className="whitespace-nowrap">{selectedOption.label}</span>
          </span>
          <span
            className={`history-chevron shrink-0 ${isOpen ? 'history-chevron-expanded' : ''}`}
          >
            <ChevronDownIcon className="h-3.5 w-3.5" />
          </span>
        </button>

        <div
          role="listbox"
          aria-labelledby={triggerId}
          inert={!isOpen}
          aria-hidden={!isOpen}
          className={`sort-menu absolute right-0 top-full z-30 mt-2 flex min-w-full w-max flex-col gap-0.5 p-1 ${
            isOpen ? 'sort-menu-open' : ''
          }`.trim()}
        >
          {options.map((option, index) => {
            const isSelected = option.value === selectedValue;
            return (
              <button
                key={option.value}
                ref={(element) => {
                  setOptionRef(index, element);
                }}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelectOption(option.value)}
                onKeyDown={(event) => handleOptionKeyDown(event, index)}
                className={`sort-menu-option flex w-full cursor-pointer items-center gap-2 px-2.5 py-1.5 text-left text-xs font-medium ${
                  isSelected ? 'sort-menu-option-selected' : ''
                }`}
              >
                {option.icon}
                <span className="whitespace-nowrap">{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
