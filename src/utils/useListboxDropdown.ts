import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';

interface UseListboxDropdownOptions {
  optionCount: number;
  selectedIndex: number;
}

export function useListboxDropdown({
  optionCount,
  selectedIndex,
}: UseListboxDropdownOptions) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const focusRafRef = useRef<number | null>(null);

  const clearPendingFocusRaf = useCallback(() => {
    if (focusRafRef.current !== null) {
      window.cancelAnimationFrame(focusRafRef.current);
      focusRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      clearPendingFocusRaf();
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      clearPendingFocusRaf();
    };
  }, [clearPendingFocusRaf, isOpen]);

  const focusOption = useCallback(
    (index: number) => {
      if (optionCount <= 0) return;
      const bounded = (index + optionCount) % optionCount;
      optionRefs.current[bounded]?.focus();
    },
    [optionCount],
  );

  const toggleOpen = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  const closeAndFocusTrigger = useCallback(() => {
    setIsOpen(false);
    triggerRef.current?.focus();
  }, []);

  const handleTriggerKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        setIsOpen(true);
        clearPendingFocusRaf();
        focusRafRef.current = window.requestAnimationFrame(() => {
          focusRafRef.current = null;
          focusOption(selectedIndex);
        });
      } else if (event.key === 'Escape' && isOpen) {
        event.preventDefault();
        setIsOpen(false);
      }
    },
    [clearPendingFocusRaf, focusOption, isOpen, selectedIndex],
  );

  const handleOptionKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        focusOption(index + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        focusOption(index - 1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        focusOption(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        focusOption(optionCount - 1);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeAndFocusTrigger();
      } else if (event.key === 'Tab') {
        setIsOpen(false);
      }
    },
    [closeAndFocusTrigger, focusOption, optionCount],
  );

  const setOptionRef = useCallback((index: number, element: HTMLButtonElement | null) => {
    optionRefs.current[index] = element;
  }, []);

  return {
    isOpen,
    setIsOpen,
    toggleOpen,
    closeAndFocusTrigger,
    dropdownRef,
    triggerRef,
    setOptionRef,
    handleTriggerKeyDown,
    handleOptionKeyDown,
  };
}
