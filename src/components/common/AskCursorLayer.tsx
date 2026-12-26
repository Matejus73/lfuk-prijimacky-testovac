import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { loadStudyGlossary } from '../../data/studyMaterials.ts';
import type {
  AskHoverPreviewDetail,
  AskSelection,
  StudyGlossaryPayload,
  Subject,
} from '../../types.ts';
import {
  ASK_HOVER_PREVIEW_EVENT,
  foldDiacritics,
  isGlossarySearchableToken,
} from '../../utils/studyAskUtils.ts';

interface AskCursorLayerProps {
  isActive: boolean;
  activeSelection?: AskSelection | null;
  isSelectionVisible?: boolean;
  cardRef: RefObject<HTMLElement | null>;
  buttonRef?: RefObject<HTMLButtonElement | null>;
  subject: Subject;
  questionId: string;
  optionTexts: Readonly<Record<string, string>>;
  onSelect: (selection: AskSelection) => void;
  onCancel: () => void;
}

interface HighlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface MarqueeRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface SearchableWordRect {
  id: string;
  word: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

const WORD_TOKEN_RE = /[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu;

const isScrollRelevantToCard = (target: EventTarget | null, card: HTMLElement | null): boolean => {
  if (!card) return false;
  if (!target || target === document || target === window) return true;
  if (!(target instanceof Node)) return false;
  return card.contains(target) || target.contains(card);
};

interface TextRangeMatch {
  start: number;
  end: number;
  label: string;
}

const collectCardTextRects = (
  card: HTMLElement,
  matchNodeText: (raw: string) => TextRangeMatch[],
  idPrefix = '',
): SearchableWordRect[] => {
  const next: SearchableWordRect[] = [];
  const targets = card.querySelectorAll<HTMLElement>(
    '[data-ask-target="question"], [data-ask-target^="option:"]',
  );
  let idx = 0;

  for (const target of targets) {
    if (target.closest('[inert]') || target.closest('[data-ask-ignore]')) continue;
    const scrollParent = target.closest<HTMLElement>('.question-option-list-scroll');
    const clipRect = scrollParent ? scrollParent.getBoundingClientRect() : null;

    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const raw = node.textContent ?? '';
      if (!raw) continue;
      const matches = matchNodeText(raw);
      for (const m of matches) {
        if (m.end <= m.start) continue;
        const range = document.createRange();
        range.setStart(node, m.start);
        range.setEnd(node, m.end);
        const rects = range.getClientRects();
        for (let ri = 0; ri < rects.length; ri += 1) {
          const r = rects[ri];
          if (r.width < 2 || r.height < 2) continue;
          if (clipRect && (r.bottom <= clipRect.top + 2 || r.top >= clipRect.bottom - 2)) {
            continue;
          }
          next.push({
            id: `${idPrefix}${idx++}`,
            word: m.label,
            left: r.left - 4,
            top: r.top - 1.5,
            width: r.width + 8,
            height: r.height + 3,
          });
        }
      }
    }
  }

  return next;
};

const isPointInRect = (
  x: number,
  y: number,
  r: { left: number; top: number; width: number; height: number },
): boolean => x >= r.left && x <= r.left + r.width && y >= r.top && y <= r.top + r.height;

const CURSOR_OFFSET_X = 20;
const CURSOR_OFFSET_Y = -20;

const rectsIntersect = (
  a: { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number },
): boolean => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

function AskCursorActive({
  cardRef,
  subject,
  questionId,
  optionTexts,
  onSelect,
  onCancel,
}: Omit<AskCursorLayerProps, 'isActive'>) {
  const [hoverRect, setHoverRect] = useState<HighlightRect | null>(null);
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
  const [glossary, setGlossary] = useState<StudyGlossaryPayload | null>(null);
  const [wordRects, setWordRects] = useState<SearchableWordRect[]>([]);
  const [hoveredWord, setHoveredWord] = useState<string | null>(null);
  const [stagedWords, setStagedWords] = useState<string[]>([]);
  const wordRectsRef = useRef<SearchableWordRect[]>([]);
  const dragStartRef = useRef<{ x: number; y: number; startedInsideCard: boolean } | null>(null);
  const didDragRef = useRef(false);
  const stagedRef = useRef<{
    optionLabels: string[];
    words: string[];
  }>({ optionLabels: [], words: [] });

  // Lazy-load glossary so searchable bio/chem terms get subtle rounded highlights in Ask mode
  useEffect(() => {
    let active = true;
    void loadStudyGlossary().then((data) => {
      if (active) setGlossary(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const measureSearchableWords = useCallback(() => {
    const card =
      cardRef.current ??
      (typeof document !== 'undefined'
        ? document.querySelector<HTMLElement>('[data-ask-card="true"]')
        : null);
    if (!card || !glossary) {
      wordRectsRef.current = [];
      setWordRects((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const cache = new Map<string, boolean>();
    const next = collectCardTextRects(card, (raw) => {
      if (raw.length < 3) return [];
      const matches: TextRangeMatch[] = [];
      WORD_TOKEN_RE.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = WORD_TOKEN_RE.exec(raw)) !== null) {
        const word = match[0];
        let ok = cache.get(word);
        if (ok === undefined) {
          ok = isGlossarySearchableToken(word, glossary);
          cache.set(word, ok);
        }
        if (ok) {
          matches.push({ start: match.index, end: match.index + word.length, label: word });
        }
      }
      return matches;
    });

    wordRectsRef.current = next;
    setWordRects(next);
  }, [cardRef, glossary]);

  useEffect(() => {
    let raf: number | null = window.requestAnimationFrame(() => {
      raf = null;
      measureSearchableWords();
    });
    const scheduleMeasure = () => {
      if (raf !== null) return;
      raf = window.requestAnimationFrame(() => {
        raf = null;
        measureSearchableWords();
      });
    };
    const handleScroll = (event: Event) => {
      if (!isScrollRelevantToCard(event.target, cardRef.current)) return;
      scheduleMeasure();
    };
    window.addEventListener('resize', scheduleMeasure, { passive: true });
    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    return () => {
      if (raf !== null) window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', handleScroll, { capture: true });
    };
  }, [cardRef, measureSearchableWords, questionId, subject]);

  // Mark document in Ask mode
  useEffect(() => {
    document.documentElement.dataset.askMode = 'active';
    return () => {
      delete document.documentElement.dataset.askMode;
    };
  }, []);

  // Pointer, marquee drag, text selection, click interception, and Escape handling
  useEffect(() => {
    const resolveTarget = (raw: EventTarget | null): HTMLElement | null => {
      if (!(raw instanceof Element)) return null;
      const card = cardRef.current;
      if (!card || !card.contains(raw)) return null;
      if (raw.closest('[data-ask-ignore]')) return null;

      const optEl = raw.closest<HTMLElement>('[data-ask-target^="option:"]');
      if (optEl && !optEl.closest('[inert]') && card.contains(optEl)) {
        return optEl;
      }

      return null;
    };

    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragStartRef.current;
      if (drag && drag.startedInsideCard) {
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        const dist = Math.hypot(dx, dy);
        const selText = window.getSelection()?.toString().trim() ?? '';
        if (dist > 14 && selText.length === 0) {
          didDragRef.current = true;
          setMarquee({
            left: Math.min(drag.x, event.clientX),
            top: Math.min(drag.y, event.clientY),
            width: Math.abs(dx),
            height: Math.abs(dy),
          });
          setHoverRect(null);
          return;
        }
      }

      const hitWord = wordRectsRef.current.find((wr) =>
        isPointInRect(event.clientX, event.clientY, wr),
      );
      const nextHoveredWord = hitWord ? hitWord.id : null;
      setHoveredWord((prev) => (prev === nextHoveredWord ? prev : nextHoveredWord));
      if (hitWord) {
        setHoverRect((prev) => (prev === null ? prev : null));
        return;
      }

      const target = resolveTarget(event.target);
      if (!target) {
        setHoverRect((prev) => (prev === null ? prev : null));
        return;
      }
      const r = target.getBoundingClientRect();
      setHoverRect((prev) =>
        prev &&
        Math.abs(prev.left - r.left) < 0.5 &&
        Math.abs(prev.top - r.top) < 0.5 &&
        Math.abs(prev.width - r.width) < 0.5 &&
        Math.abs(prev.height - r.height) < 0.5
          ? prev
          : {
              left: r.left,
              top: r.top,
              width: r.width,
              height: r.height,
            },
      );
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const card = cardRef.current;
      if (!card) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('[data-ask-ignore]')) return;
      if (!target || !card.contains(target)) {
        dragStartRef.current = null;
        return;
      }
      dragStartRef.current = {
        x: event.clientX,
        y: event.clientY,
        startedInsideCard: true,
      };
      didDragRef.current = false;
    };

    const handlePointerUp = (event: PointerEvent) => {
      const card = cardRef.current;
      const drag = dragStartRef.current;
      dragStartRef.current = null;
      setMarquee(null);
      if (!card || !drag || !drag.startedInsideCard) return;

      const sel = window.getSelection();
      const selectedText = sel?.toString().trim() ?? '';
      if (
        selectedText.length >= 2 &&
        selectedText.length <= 80 &&
        sel?.anchorNode &&
        card.contains(sel.anchorNode)
      ) {
        didDragRef.current = true;
        onSelect({
          kind: 'word',
          subject,
          questionId,
          query: selectedText,
        });
        return;
      }

      if (didDragRef.current) {
        const box = {
          left: Math.min(drag.x, event.clientX),
          top: Math.min(drag.y, event.clientY),
          right: Math.max(drag.x, event.clientX),
          bottom: Math.max(drag.y, event.clientY),
        };
        const hitLabels: string[] = [];
        for (const el of card.querySelectorAll<HTMLElement>('[data-ask-target^="option:"]')) {
          if (el.closest('[inert]')) continue;
          const r = el.getBoundingClientRect();
          if (rectsIntersect(box, r)) {
            const label = el.dataset.askTarget?.slice('option:'.length);
            if (label && !hitLabels.includes(label)) {
              hitLabels.push(label);
            }
          }
        }
        if (hitLabels.length > 0) {
          onSelect({
            kind: 'options',
            subject,
            questionId,
            optionLabels: hitLabels,
            optionTexts,
          });
        }
      }
    };

    const syncStagedHighlights = () => {
      const card = cardRef.current;
      if (!card) return;
      const staged = stagedRef.current;
      for (const el of card.querySelectorAll<HTMLElement>('[data-ask-target^="option:"]')) {
        const label = el.dataset.askTarget?.slice('option:'.length);
        if (label && staged.optionLabels.includes(label)) {
          el.setAttribute('data-ask-selected', 'option');
        } else {
          el.removeAttribute('data-ask-selected');
        }
      }
    };

    const clearStagedHighlights = () => {
      stagedRef.current = { optionLabels: [], words: [] };
      setStagedWords([]);
      const card = cardRef.current;
      if (!card) return;
      for (const el of card.querySelectorAll<HTMLElement>('[data-ask-selected]')) {
        el.removeAttribute('data-ask-selected');
      }
    };

    const hasAnyStaged = () => {
      const s = stagedRef.current;
      return s.optionLabels.length > 0 || s.words.length > 0;
    };

    const commitStaged = () => {
      const s = stagedRef.current;
      const total = s.optionLabels.length + s.words.length;
      if (total === 0) return;
      const payload = { optionLabels: [...s.optionLabels], words: [...s.words] };
      clearStagedHighlights();

      if (payload.optionLabels.length > 0 && payload.words.length === 0) {
        onSelect({ kind: 'options', subject, questionId, optionLabels: payload.optionLabels, optionTexts });
      } else if (payload.optionLabels.length === 0 && payload.words.length === 1) {
        onSelect({ kind: 'word', subject, questionId, query: payload.words[0] });
      } else {
        onSelect({
          kind: 'multi',
          subject,
          questionId,
          optionLabels: payload.optionLabels,
          optionTexts,
          words: payload.words,
        });
      }
    };

    const toggleStagedWord = (word: string) => {
      const s = stagedRef.current;
      const idx = s.words.indexOf(word);
      if (idx >= 0) s.words.splice(idx, 1);
      else s.words.push(word);
      setStagedWords([...s.words]);
    };

    const toggleStagedOption = (label: string) => {
      const s = stagedRef.current;
      const idx = s.optionLabels.indexOf(label);
      if (idx >= 0) s.optionLabels.splice(idx, 1);
      else s.optionLabels.push(label);
      syncStagedHighlights();
    };

    const handleClickCapture = (event: MouseEvent) => {
      const card = cardRef.current;
      if (!card) return;
      const raw = event.target instanceof Element ? event.target : null;
      if (!raw || !card.contains(raw)) return;
      if (raw.closest('[data-ask-ignore]')) return;

      event.preventDefault();
      event.stopPropagation();

      if (didDragRef.current) {
        didDragRef.current = false;
        return;
      }

      const selText = window.getSelection()?.toString().trim() ?? '';
      if (selText.length >= 2 && selText.length <= 80) {
        if (event.shiftKey || hasAnyStaged()) {
          toggleStagedWord(selText);
          if (!event.shiftKey) commitStaged();
        } else {
          onSelect({ kind: 'word', subject, questionId, query: selText });
        }
        return;
      }

      const hitWord = wordRectsRef.current.find((wr) =>
        isPointInRect(event.clientX, event.clientY, wr),
      );
      if (hitWord) {
        if (event.shiftKey || hasAnyStaged()) {
          toggleStagedWord(hitWord.word);
          if (!event.shiftKey) commitStaged();
        } else {
          onSelect({ kind: 'word', subject, questionId, query: hitWord.word });
        }
        return;
      }

      const target = resolveTarget(raw);
      if (!target) return;

      const label = target.dataset.askTarget?.slice('option:'.length);
      if (!label) return;
      if (event.shiftKey || hasAnyStaged()) {
        toggleStagedOption(label);
        if (!event.shiftKey) commitStaged();
      } else {
        onSelect({
          kind: 'options',
          subject,
          questionId,
          optionLabels: [label],
          optionTexts,
        });
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        clearStagedHighlights();
        onCancel();
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === 'Shift' && hasAnyStaged()) {
        commitStaged();
      }
    };

    const handleScroll = (event: Event) => {
      if (!isScrollRelevantToCard(event.target, cardRef.current)) return;
      setHoverRect((prev) => (prev === null ? prev : null));
    };

    const handleWindowBlur = () => {
      if (hasAnyStaged()) {
        clearStagedHighlights();
      }
      dragStartRef.current = null;
      setMarquee(null);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('pointerup', handlePointerUp, true);
    window.addEventListener('click', handleClickCapture, true);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    return () => {
      clearStagedHighlights();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('pointerup', handlePointerUp, true);
      window.removeEventListener('click', handleClickCapture, true);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('scroll', handleScroll, { capture: true });
    };
  }, [cardRef, onCancel, onSelect, optionTexts, questionId, subject]);

  return (
    <>
      {wordRects.map((wr) => (
        <div
          key={wr.id}
          aria-hidden="true"
          className={`ask-searchable-word-pill ${
            hoveredWord === wr.id || stagedWords.includes(wr.word)
              ? 'ask-searchable-word-pill-hover'
              : ''
          }`.trim()}
          style={{
            left: `${wr.left}px`,
            top: `${wr.top}px`,
            width: `${wr.width}px`,
            height: `${wr.height}px`,
          }}
        />
      ))}

      {hoverRect && !marquee && (
        <div
          aria-hidden="true"
          className="ask-hover-ring ask-hover-ring-option"
          style={{
            left: `${hoverRect.left}px`,
            top: `${hoverRect.top}px`,
            width: `${hoverRect.width}px`,
            height: `${hoverRect.height}px`,
          }}
        />
      )}

      {marquee && (
        <div
          aria-hidden="true"
          className="ask-marquee-box"
          style={{
            left: `${marquee.left}px`,
            top: `${marquee.top}px`,
            width: `${marquee.width}px`,
            height: `${marquee.height}px`,
          }}
        />
      )}
    </>
  );
}

export function AskCursorLayer({
  isActive,
  activeSelection = null,
  isSelectionVisible = true,
  ...props
}: AskCursorLayerProps) {
  const { cardRef, buttonRef, subject, questionId } = props;
  const floatingRef = useRef<HTMLDivElement>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const isActiveRef = useRef(isActive);
  const badgeRafRef = useRef<number | null>(null);
  const wakeBadgeLoopRef = useRef<(() => void) | null>(null);
  const badgeRef = useRef({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    scale: 0.32,
    opacity: 0,
    seeded: false,
  });

  const [selectedWordRects, setSelectedWordRects] = useState<SearchableWordRect[]>([]);
  const [hoverPreview, setHoverPreview] = useState<AskHoverPreviewDetail>(null);

  useEffect(() => {
    const handleGlobalMove = (event: PointerEvent) => {
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
      if (isActiveRef.current) {
        wakeBadgeLoopRef.current?.();
      }
    };
    window.addEventListener('pointermove', handleGlobalMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleGlobalMove);
  }, []);

  // Fly floating rounded '?' smoothly out of the Ask button on open and back in on close
  useEffect(() => {
    isActiveRef.current = isActive;
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const getBtnCenter = () => {
      const r = buttonRef?.current?.getBoundingClientRect();
      if (!r || r.width === 0 || r.height === 0) return null;
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };

    const btnCenter = getBtnCenter();
    const state = badgeRef.current;
    const el = floatingRef.current;

    if (isActive && btnCenter && (!state.seeded || state.opacity < 0.05)) {
      state.x = btnCenter.x;
      state.y = btnCenter.y;
      state.vx = 0;
      state.vy = 0;
      state.scale = 0.34;
      state.opacity = 1;
      state.seeded = true;
      if (el) {
        el.style.opacity = '1';
        el.style.transform = `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0) translate(-50%, -50%) scale(${state.scale.toFixed(3)}) rotate(0deg)`;
      }
    }

    if (badgeRafRef.current !== null) {
      window.cancelAnimationFrame(badgeRafRef.current);
      badgeRafRef.current = null;
    }

    if (!state.seeded && !isActive) return;

    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - prev) / 1000, 0.05);
      prev = now;
      const active = isActiveRef.current;
      const node = floatingRef.current;

      let targetX = state.x;
      let targetY = state.y;
      if (active) {
        const ptr = lastPointerRef.current ?? getBtnCenter();
        if (ptr) {
          targetX = ptr.x + CURSOR_OFFSET_X;
          targetY = ptr.y + CURSOR_OFFSET_Y;
        }
      } else {
        const bc = getBtnCenter();
        if (bc) {
          targetX = bc.x;
          targetY = bc.y;
        }
      }

      const targetScale = active ? 1 : 0.32;
      const targetOpacity = active ? 1 : 0;

      if (prefersReduced) {
        state.x = targetX;
        state.y = targetY;
        state.vx = 0;
        state.vy = 0;
        state.scale = targetScale;
        state.opacity = targetOpacity;
      } else {
        const k = active ? 175 : 135;
        const damp = active ? 22 : 20;
        state.vx += (targetX - state.x) * k * dt;
        state.vy += (targetY - state.y) * k * dt;
        const decay = Math.exp(-damp * dt);
        state.vx *= decay;
        state.vy *= decay;
        state.x += state.vx * dt;
        state.y += state.vy * dt;

        const scaleRate = 1 - Math.exp(-(active ? 16 : 8.5) * dt);
        const opacityRate = 1 - Math.exp(-(active ? 16 : 7.5) * dt);
        state.scale += (targetScale - state.scale) * scaleRate;
        state.opacity += (targetOpacity - state.opacity) * opacityRate;
      }

      if (node) {
        const tilt = prefersReduced
          ? 0
          : Math.max(-22, Math.min(22, state.vx * 0.022));
        node.style.opacity = state.opacity < 0.01 ? '0' : state.opacity.toFixed(3);
        node.style.transform = `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0) translate(-50%, -50%) scale(${state.scale.toFixed(3)}) rotate(${tilt.toFixed(2)}deg)`;
      }

      const settledInactive =
        !active &&
        Math.hypot(targetX - state.x, targetY - state.y) < 1.5 &&
        Math.hypot(state.vx, state.vy) < 4 &&
        state.opacity < 0.015;

      const settledActive =
        active &&
        Math.hypot(targetX - state.x, targetY - state.y) < 0.5 &&
        Math.hypot(state.vx, state.vy) < 1 &&
        Math.abs(targetScale - state.scale) < 0.005 &&
        Math.abs(targetOpacity - state.opacity) < 0.01;

      if (settledInactive) {
        state.opacity = 0;
        state.vx = 0;
        state.vy = 0;
        if (node) node.style.opacity = '0';
        badgeRafRef.current = null;
        return;
      }

      if (settledActive) {
        state.x = targetX;
        state.y = targetY;
        state.vx = 0;
        state.vy = 0;
        state.scale = targetScale;
        state.opacity = targetOpacity;
        if (node) {
          node.style.opacity = '1';
          node.style.transform = `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0) translate(-50%, -50%) scale(1) rotate(0deg)`;
        }
        badgeRafRef.current = null;
        return;
      }

      badgeRafRef.current = window.requestAnimationFrame(tick);
    };

    wakeBadgeLoopRef.current = () => {
      if (badgeRafRef.current === null) {
        prev = performance.now();
        badgeRafRef.current = window.requestAnimationFrame(tick);
      }
    };

    badgeRafRef.current = window.requestAnimationFrame(tick);
    return () => {
      wakeBadgeLoopRef.current = null;
      if (badgeRafRef.current !== null) {
        window.cancelAnimationFrame(badgeRafRef.current);
        badgeRafRef.current = null;
      }
    };
  }, [buttonRef, isActive]);

  useEffect(() => {
    const handleHoverPreview = (event: Event) => {
      const detail = (event as CustomEvent<AskHoverPreviewDetail>).detail ?? null;
      setHoverPreview(detail);
    };
    window.addEventListener(ASK_HOVER_PREVIEW_EVENT, handleHoverPreview);
    return () => window.removeEventListener(ASK_HOVER_PREVIEW_EVENT, handleHoverPreview);
  }, []);

  // Keep the hovered card's target (or active asked/searched target) highlighted cleanly
  useEffect(() => {
    const card =
      cardRef.current ??
      (typeof document !== 'undefined'
        ? document.querySelector<HTMLElement>('[data-ask-card="true"]')
        : null);
    const marked: HTMLElement[] = [];

    const effectiveKind =
      hoverPreview &&
      hoverPreview.subject === subject &&
      hoverPreview.questionId === questionId
        ? hoverPreview
        : isSelectionVisible &&
            activeSelection &&
            activeSelection.subject === subject &&
            activeSelection.questionId === questionId
          ? activeSelection
          : null;

    if (card && effectiveKind) {
      if (effectiveKind.kind === 'option') {
        const el = card.querySelector<HTMLElement>(`[data-ask-target="option:${effectiveKind.label}"]`);
        if (el) {
          el.setAttribute('data-ask-selected', 'option');
          marked.push(el);
        }
      } else if (effectiveKind.kind === 'options') {
        for (const label of effectiveKind.optionLabels) {
          const el = card.querySelector<HTMLElement>(`[data-ask-target="option:${label}"]`);
          if (el) {
            el.setAttribute('data-ask-selected', 'option');
            marked.push(el);
          }
        }
      }
    }

    const measureSelectedWord = () => {
      if (!card || effectiveKind?.kind !== 'word') {
        setSelectedWordRects((prev) => (prev.length === 0 ? prev : []));
        return;
      }
      const needle = foldDiacritics(effectiveKind.query.trim());
      if (needle.length < 2) {
        setSelectedWordRects((prev) => (prev.length === 0 ? prev : []));
        return;
      }
      const next = collectCardTextRects(
        card,
        (raw) => {
          const folded = foldDiacritics(raw);
          const matches: TextRangeMatch[] = [];
          let from = 0;
          while (from < folded.length) {
            const found = folded.indexOf(needle, from);
            if (found === -1) break;
            matches.push({
              start: found,
              end: Math.min(raw.length, found + needle.length),
              label: '',
            });
            from = found + Math.max(1, needle.length);
          }
          return matches;
        },
        'sel-',
      );
      setSelectedWordRects(next);
    };

    let raf: number | null = window.requestAnimationFrame(() => {
      raf = null;
      measureSelectedWord();
    });
    const scheduleMeasure = () => {
      if (effectiveKind?.kind !== 'word' || raf !== null) return;
      raf = window.requestAnimationFrame(() => {
        raf = null;
        measureSelectedWord();
      });
    };
    const onScroll = (event: Event) => {
      if (effectiveKind?.kind !== 'word') return;
      if (!isScrollRelevantToCard(event.target, card)) return;
      scheduleMeasure();
    };
    window.addEventListener('resize', scheduleMeasure, { passive: true });
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });

    return () => {
      if (raf !== null) window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', onScroll, { capture: true });
      for (const el of marked) {
        el.removeAttribute('data-ask-selected');
      }
    };
  }, [activeSelection, cardRef, hoverPreview, isSelectionVisible, questionId, subject]);

  return (
    <>
      {selectedWordRects.map((wr) => (
        <div
          key={wr.id}
          aria-hidden="true"
          className="ask-selected-word-pill"
          style={{
            left: `${wr.left}px`,
            top: `${wr.top}px`,
            width: `${wr.width}px`,
            height: `${wr.height}px`,
          }}
        />
      ))}

      {isActive && <AskCursorActive {...props} />}

      <div ref={floatingRef} aria-hidden="true" className="ask-cursor-badge">
        <svg
          viewBox="0 0 24 24"
          width="38"
          height="38"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M8.1 8.4A4.1 4.1 0 1 1 14.3 12c-1.4.8-2.3 1.55-2.3 3" />
          <circle cx="12" cy="19.6" r="1.95" fill="currentColor" stroke="none" />
        </svg>
      </div>
    </>
  );
}
