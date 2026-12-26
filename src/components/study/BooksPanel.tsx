import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  STUDY_MATERIALS,
  STUDY_MATERIAL_BY_ID,
  getStudyMaterialById,
  loadStudyBboxDoc,
  loadStudyGlossary,
  loadStudyOptionLinksForSubject,
  loadStudySearchIndex,
} from '../../data/studyMaterials.ts';
import type {
  AskSelection,
  QuestionStudyOptionLinksMap,
  StudyCropBox,
  StudyGlossaryEntry,
  StudyGlossaryPayload,
  StudyMaterial,
  StudyMaterialLink,
  StudySearchIndexPayload,
  Subject,
} from '../../types.ts';
import {
  buildGlossaryCutoutItem,
  emitAskHoverPreview,
  findSectionForPdfPage,
  findWordHighlightBoxesInPage,
  getBookCoverStyle,
  lookupGlossaryTerm,
  resolveOptionsCutoutItems,
  searchStudyIndex,
  type ResolvedCutoutItem,
  type ResolvedOptionCutout,
} from '../../utils/studyAskUtils.ts';
import {
  filterStudyMaterials,
  formatStudyFileSize,
} from '../../utils/studyMaterialsUtils.ts';
import { schedulePersist } from '../../utils/deferredPersistence.ts';
import {
  loadStoredLastBookState,
  saveStoredLastBookState,
  type StoredLastBookState,
} from '../../utils/storageUtils.ts';
import {
  ArrowLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  LearnIcon,
  SearchIcon,
} from '../common/Icons.tsx';
import { InlineBookReader } from './InlineBookReader.tsx';
import { PdfCutoutCard } from './PdfCutoutCard.tsx';
import { renderRoundedWordHighlights } from './highlightText.tsx';
import { getBookCoverUrl } from './bookCovers.ts';

interface ReaderTarget {
  materialId: string;
  page: number;
  spreadSide?: 'left' | 'right' | 'both';
  passageOutlineBox?: StudyCropBox;
  highlightBoxes?: StudyCropBox[];
  section?: string;
  returnView: 'shelf' | 'ask';
}

interface BooksPanelProps {
  currentSubject: Subject;
  currentQuestionId: string;
  currentQuestionLinks?: readonly StudyMaterialLink[];
  availableIds: Set<string> | null;
  askSelection: AskSelection | null;
  onClearAskSelection: () => void;
  isExpanded: boolean;
  onSetExpanded: (expanded: boolean) => void;
  isActive?: boolean;
}

const DEFAULT_BOOK_CATEGORIES = new Set(['textbook', 'supplement']);

const resolveSearchHitsForQuery = async (
  searchIndex: StudySearchIndexPayload,
  query: string,
  options: {
    subject: Subject;
    currentLinks?: readonly StudyMaterialLink[];
    excludePageSig?: string | null;
    maxHits: number;
    idPrefix?: string;
  },
): Promise<ResolvedCutoutItem[]> => {
  const hits = searchStudyIndex(searchIndex, query, {
    subject: options.subject,
    currentLinks: options.currentLinks,
    materialsById: STUDY_MATERIAL_BY_ID,
    limit: options.maxHits + 1,
  });

  const filteredHits = hits.filter(
    (h) => `${h.materialId}:${h.page}` !== options.excludePageSig,
  );
  const items = await Promise.all(
    filteredHits.slice(0, options.maxHits).map(async (hit) => {
      const mat = getStudyMaterialById(hit.materialId);
      if (!mat) return null;
      const bboxDoc = await loadStudyBboxDoc(hit.materialId);
      const pageDoc = bboxDoc?.pages.find((p) => p.page === hit.page);
      const match = pageDoc ? findWordHighlightBoxesInPage(pageDoc, query, mat.isSpread) : null;
      const fallbackBox: StudyCropBox = {
        page: hit.page,
        x: 0,
        y: 0,
        w: 1,
        h: 1,
      };
      const item: ResolvedCutoutItem = {
        id: `${options.idPrefix ?? 'srch'}-${hit.materialId}-${hit.page}-${query}`,
        materialId: hit.materialId,
        pdfPageStart: hit.page,
        pdfPageEnd: hit.page,
        spreadSide: match?.spreadSide,
        section: findSectionForPdfPage(mat, hit.page),
        role: 'search',
        matchBadge: hit.isFromCurrentQuestion ? 'exact' : 'related',
        startAnchor: match?.snippet ?? `Match in ${mat.shortTitle}, PDF p. ${hit.page}`,
        endAnchor: '',
        boxes: [match?.cropBox ?? fallbackBox],
        highlightBoxes: match?.highlightBoxes,
      };
      return item;
    }),
  );

  return items.filter((x): x is ResolvedCutoutItem => x !== null);
};

interface AskOptionResultCardProps {
  option: ResolvedOptionCutout;
  subject: Subject;
  questionId: string;
  isLocalAvailable: boolean;
  onOpenPage: (target: Omit<ReaderTarget, 'returnView'>) => void;
}

const AskOptionResultCard = memo(function AskOptionResultCard({
  option,
  subject,
  questionId,
  isLocalAvailable,
  onOpenPage,
}: AskOptionResultCardProps) {
  return (
    <div
      className="books-result-card books-result-card-expanded"
      onPointerEnter={() =>
        emitAskHoverPreview({
          kind: 'option',
          subject,
          questionId,
          label: option.label,
        })
      }
      onPointerLeave={() => emitAskHoverPreview(null)}
    >
      <div className="books-result-header">
        <span className="books-result-label">
          {option.label.toLowerCase()})
        </span>
        <span className="books-result-text" lang="sk">
          {option.text || `Option ${option.label.toUpperCase()}`}
        </span>
      </div>
      <div className="books-result-drawer books-result-drawer-open">
        <div className="books-result-drawer-inner">
          <div className="books-result-body">
            <p className="books-option-explanation" lang="sk">
              {option.explanation}
            </p>
            {option.cutout && (
              <PdfCutoutCard
                item={option.cutout}
                isLocalAvailable={isLocalAvailable}
                onOpenPage={onOpenPage}
                hideAnchorText
                compact
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

interface BookShelfCardProps {
  book: StudyMaterial;
  isLocalAvailable: boolean;
  onOpen: (materialId: string) => void;
}

const BookShelfCard = memo(function BookShelfCard({
  book,
  isLocalAvailable,
  onOpen,
}: BookShelfCardProps) {
  const cover = getBookCoverStyle(book);
  const coverUrl = getBookCoverUrl(book.id);
  const coverObjRef = useRef<HTMLDivElement>(null);
  const pagesLabel = `${book.pages} ${book.isSpread ? 'spr.' : 'p.'}`;
  const metaSummary = `${pagesLabel} · ${
    isLocalAvailable ? 'Local' : formatStudyFileSize(book.sizeBytes)
  }`;

  const resetTilt = useCallback(() => {
    const obj = coverObjRef.current;
    if (!obj) return;
    delete obj.dataset.tilting;
    obj.style.removeProperty('--book-tilt-y');
    obj.style.removeProperty('--book-tilt-x');
    obj.style.removeProperty('--book-sheen-x');
    obj.style.removeProperty('--book-sheen-y');
  }, []);

  const handlePointerMove = useCallback((event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== 'mouse') return;
    const obj = coverObjRef.current;
    if (!obj) return;
    const rect = obj.getBoundingClientRect();
    const dx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2));
    const dy = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2));
    obj.dataset.tilting = 'true';
    obj.style.setProperty('--book-tilt-y', `${(dx * 9).toFixed(2)}deg`);
    obj.style.setProperty('--book-tilt-x', `${(-dy * 7).toFixed(2)}deg`);
    obj.style.setProperty('--book-sheen-x', `${(50 + dx * 32).toFixed(1)}%`);
    obj.style.setProperty('--book-sheen-y', `${(50 + dy * 32).toFixed(1)}%`);
  }, []);

  return (
    <button
      type="button"
      role="listitem"
      aria-label={`${book.shortTitle} (${metaSummary})`}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      onPointerCancel={resetTilt}
      onBlur={resetTilt}
      onClick={() => onOpen(book.id)}
      className={`book-shelf-item ${cover.accentClass}`.trim()}
    >
      <div className="book-cover-stage">
        <div
          ref={coverObjRef}
          className={`book-cover-object ${
            coverUrl ? 'book-cover-object-photo' : 'book-cover-object-fallback'
          }`.trim()}
        >
          {coverUrl ? (
            <img
              src={coverUrl}
              alt=""
              loading="lazy"
              decoding="async"
              className="book-cover-img"
            />
          ) : (
            <div className="book-cover-fallback-inner">
              <span className="book-cover-spine" aria-hidden="true" />
              <div className="book-cover-top">
                <span className="book-cover-eyebrow">{cover.eyebrow}</span>
                {cover.volumeBadge && (
                  <span className="book-cover-vol">{cover.volumeBadge}</span>
                )}
              </div>
              <div className="book-cover-title" lang="sk">
                {book.shortTitle}
              </div>
              <div className="book-cover-fallback-footer">{pagesLabel}</div>
            </div>
          )}
          <span className="book-cover-binding" aria-hidden="true" />
          <span className="book-cover-sheen" aria-hidden="true" />
        </div>
      </div>
    </button>
  );
});

const NoteShelfRow = memo(function NoteShelfRow({
  book,
  isLocalAvailable,
  availabilityKnown,
  onOpen,
}: BookShelfCardProps & { availabilityKnown: boolean }) {
  const cover = getBookCoverStyle(book);
  const subjectShort = book.subject === 'Biology' ? 'Bio' : 'Chem';
  const showDriveTag = availabilityKnown && !isLocalAvailable;
  const metaText = `${subjectShort} · ${book.pages} ${book.isSpread ? 'spr.' : 'p.'}`;

  return (
    <button
      type="button"
      role="listitem"
      onClick={() => onOpen(book.id)}
      className={`books-note-row ${cover.accentClass}`.trim()}
    >
      <span className="books-note-spine" aria-hidden="true" />
      <span className="books-note-body">
        <span className="books-note-title" lang="sk">
          {book.shortTitle}
        </span>
        <span className="books-note-meta">
          <span>{metaText}</span>
          {showDriveTag && <span className="book-shelf-tag">Drive</span>}
        </span>
      </span>
      <ChevronRightIcon className="books-note-chevron h-3.5 w-3.5 shrink-0" />
    </button>
  );
});

export const BooksPanel = memo(function BooksPanel({
  currentSubject,
  currentQuestionId,
  currentQuestionLinks,
  availableIds,
  askSelection,
  onClearAskSelection,
  isExpanded,
  onSetExpanded,
  isActive = true,
}: BooksPanelProps) {
  const [subjectFilter, setSubjectFilter] = useState<'all' | Subject>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [rawDebouncedQuery, setRawDebouncedQuery] = useState('');
  const [scrollEdges, setScrollEdges] = useState({ top: false, bottom: false });
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [readerState, setReaderState] = useState<{
    askRef: AskSelection | null;
    target: ReaderTarget | null;
  }>({ askRef: null, target: null });

  const [glossary, setGlossary] = useState<StudyGlossaryPayload | null>(null);
  const [searchIndex, setSearchIndex] = useState<StudySearchIndexPayload | null>(null);
  const [optionsBySubject, setOptionsBySubject] = useState<
    Partial<Record<Subject, QuestionStudyOptionLinksMap>>
  >({});
  const [wordSearchState, setWordSearchState] = useState<{
    query: string;
    items: ResolvedCutoutItem[];
  }>({ query: '', items: [] });
  const [multiWordSearchState, setMultiWordSearchState] = useState<{
    key: string;
    byWord: Record<string, ResolvedCutoutItem[]>;
  }>({ key: '', byWord: {} });
  const lastBookRef = useRef<StoredLastBookState | null>(loadStoredLastBookState());

  // Lazy-load glossary & search index when Books panel is mounted
  useEffect(() => {
    let active = true;
    void loadStudyGlossary().then((data) => {
      if (active) setGlossary(data);
    });
    void loadStudySearchIndex().then((data) => {
      if (active) setSearchIndex(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const readerTarget = readerState.askRef === askSelection ? readerState.target : null;

  // Collapse full view if the active book reader closes (e.g. due to a new Ask selection)
  useEffect(() => {
    if (!readerTarget && isExpanded) {
      onSetExpanded(false);
    }
  }, [isExpanded, onSetExpanded, readerTarget]);

  // Lazy-load option links needed for the active Ask selection
  useEffect(() => {
    if (!askSelection) return;
    let active = true;
    const subj = askSelection.subject;
    const needOptions =
      askSelection.kind === 'options' ||
      (askSelection.kind === 'multi' && askSelection.optionLabels.length > 0);
    if (needOptions && !optionsBySubject[subj]) {
      void loadStudyOptionLinksForSubject(subj).then((data) => {
        if (active) {
          setOptionsBySubject((prev) => (prev[subj] ? prev : { ...prev, [subj]: data }));
        }
      });
    }
    return () => {
      active = false;
    };
  }, [askSelection, optionsBySubject]);

  // Debounce shelf full-text search so typing doesn't spam index scans / bbox fetches
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      return;
    }
    const timer = window.setTimeout(() => {
      setRawDebouncedQuery(trimmed);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const debouncedSearchQuery = searchQuery.trim().length < 2 ? '' : rawDebouncedQuery;

  const updateScrollEdges = useCallback(() => {
    const el = scrollAreaRef.current;
    if (!el) return;
    const top = el.scrollTop > 1;
    const bottom = el.scrollHeight - el.clientHeight - el.scrollTop > 2;
    setScrollEdges((prev) =>
      prev.top === top && prev.bottom === bottom ? prev : { top, bottom },
    );
  }, []);

  const activeAsk = askSelection;
  const activeWordQuery = activeAsk?.kind === 'word' ? activeAsk.query : debouncedSearchQuery;
  const isSearchPendingDebounce =
    !activeAsk &&
    searchQuery.trim().length >= 2 &&
    searchQuery.trim() !== debouncedSearchQuery;
  const isAskForCurrentQuestion =
    activeAsk !== null &&
    activeAsk.subject === currentSubject &&
    activeAsk.questionId === currentQuestionId;

  // Compute glossary match for active word Ask OR live Books search query (>= 2 chars)
  const glossaryMatch: StudyGlossaryEntry | null = useMemo(() => {
    if (!activeWordQuery || activeWordQuery.trim().length < 2) return null;
    return lookupGlossaryTerm(glossary, activeWordQuery);
  }, [activeWordQuery, glossary]);

  const shouldSearchWords =
    isActive && searchIndex !== null && activeWordQuery.trim().length >= 2;
  const wordCutouts =
    shouldSearchWords && wordSearchState.query === activeWordQuery.trim()
      ? wordSearchState.items
      : [];
  const isWordSearching =
    shouldSearchWords && wordSearchState.query !== activeWordQuery.trim();

  const glossaryPageSig =
    glossaryMatch?.materialId && glossaryMatch.pdfPage
      ? `${glossaryMatch.materialId}:${glossaryMatch.pdfPage}`
      : null;

  // Load ranked book search hits + word highlight bounding boxes
  useEffect(() => {
    const q = activeWordQuery.trim();
    if (!shouldSearchWords || !searchIndex) {
      return;
    }

    let cancelled = false;

    void resolveSearchHitsForQuery(searchIndex, q, {
      subject: activeAsk?.subject ?? currentSubject,
      currentLinks: currentQuestionLinks,
      excludePageSig: glossaryPageSig,
      maxHits: 5,
    })
      .then((items) => {
        if (cancelled) return;
        setWordSearchState({ query: q, items });
      })
      .catch((err) => {
        console.error('[BooksPanel] Word search failed:', err);
        if (cancelled) return;
        setWordSearchState({ query: q, items: [] });
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeAsk?.subject,
    activeWordQuery,
    currentQuestionLinks,
    currentSubject,
    glossaryPageSig,
    searchIndex,
    shouldSearchWords,
  ]);

  const multiWordsKey =
    activeAsk?.kind === 'multi' && activeAsk.words.length > 0
      ? `${activeAsk.subject}:${activeAsk.questionId}:${activeAsk.words.join('|')}`
      : '';

  useEffect(() => {
    if (!isActive || !searchIndex || activeAsk?.kind !== 'multi' || activeAsk.words.length === 0) {
      return;
    }

    let cancelled = false;
    const wordsToSearch = activeAsk.words.slice(0, 3);
    void Promise.all(
      wordsToSearch.map(async (word) => {
        const match = lookupGlossaryTerm(glossary, word);
        const excludePageSig =
          match?.materialId && match.pdfPage ? `${match.materialId}:${match.pdfPage}` : null;
        const items = await resolveSearchHitsForQuery(searchIndex, word, {
          subject: activeAsk.subject,
          currentLinks: currentQuestionLinks,
          excludePageSig,
          maxHits: 2,
          idPrefix: 'multi-srch',
        });
        return [word, items] as const;
      }),
    )
      .then((entries) => {
        if (cancelled) return;
        const byWord: Record<string, ResolvedCutoutItem[]> = {};
        for (const [word, items] of entries) {
          byWord[word] = items;
        }
        setMultiWordSearchState({ key: multiWordsKey, byWord });
      })
      .catch((err) => {
        console.error('[BooksPanel] Multi-word search failed:', err);
        if (cancelled) return;
        setMultiWordSearchState({ key: multiWordsKey, byWord: {} });
      });

    return () => {
      cancelled = true;
    };
  }, [activeAsk, currentQuestionLinks, glossary, isActive, multiWordsKey, searchIndex]);

  const { filteredBooks, filteredNotes } = useMemo(() => {
    const base = filterStudyMaterials(STUDY_MATERIALS, {
      subject: subjectFilter,
      category: 'all',
      query: searchQuery,
    });
    return {
      filteredBooks: base.filter((m) => DEFAULT_BOOK_CATEGORIES.has(m.category)),
      filteredNotes: base.filter((m) => m.category === 'notes'),
    };
  }, [searchQuery, subjectFilter]);

  const optionCutouts = useMemo(() => {
    if (
      !activeAsk ||
      (activeAsk.kind !== 'options' && activeAsk.kind !== 'multi') ||
      activeAsk.optionLabels.length === 0
    ) {
      return [];
    }
    return resolveOptionsCutoutItems(
      optionsBySubject[activeAsk.subject],
      activeAsk.questionId,
      activeAsk.optionLabels,
      activeAsk.optionTexts,
      STUDY_MATERIAL_BY_ID,
    );
  }, [activeAsk, optionsBySubject]);

  const isLocal = (materialId: string) => availableIds !== null && availableIds.has(materialId);
  const availabilityKnown = availableIds !== null;

  useEffect(() => {
    const frame = requestAnimationFrame(updateScrollEdges);
    return () => cancelAnimationFrame(frame);
  }, [activeAsk, filteredBooks.length, filteredNotes.length, glossaryMatch, wordCutouts.length, updateScrollEdges]);

  useEffect(() => {
    return () => {
      emitAskHoverPreview(null);
    };
  }, [askSelection]);

  const openPageFromAsk = useCallback(
    (target: Omit<ReaderTarget, 'returnView'>) => {
      setReaderState({ askRef: askSelection, target: { ...target, returnView: 'ask' } });
    },
    [askSelection],
  );

  const openPageFromShelf = useCallback(
    (target: Omit<ReaderTarget, 'returnView'>) => {
      setReaderState({ askRef: askSelection, target: { ...target, returnView: 'shelf' } });
    },
    [askSelection],
  );

  const handleOpenBookFromShelf = useCallback(
    (materialId: string) => {
      const saved = lastBookRef.current;
      const mat = getStudyMaterialById(materialId);
      const resumePage =
        saved && saved.materialId === materialId && mat
          ? Math.min(Math.max(1, saved.page), Math.max(1, mat.pages))
          : 1;
      const resumeSide = saved && saved.materialId === materialId ? saved.spreadSide : undefined;
      setReaderState({
        askRef: askSelection,
        target: { materialId, page: resumePage, spreadSide: resumeSide, returnView: 'shelf' },
      });
    },
    [askSelection],
  );

  const activeReaderMaterialId = readerTarget?.materialId ?? null;
  const handleReaderPageChange = useCallback(
    (nextPage: number, spreadSide: 'left' | 'right' | 'both') => {
      if (!activeReaderMaterialId) return;
      const next: StoredLastBookState = {
        materialId: activeReaderMaterialId,
        page: nextPage,
        spreadSide,
      };
      lastBookRef.current = next;
      schedulePersist('last-book-state', () => saveStoredLastBookState(next));
    },
    [activeReaderMaterialId],
  );

  // Inline full-page reader view
  if (readerTarget) {
    const mat: StudyMaterial | undefined = getStudyMaterialById(readerTarget.materialId);
    if (mat) {
      return (
        <InlineBookReader
          key={`${mat.id}:${readerTarget.page}:${readerTarget.spreadSide ?? 'both'}`}
          material={mat}
          initialPage={readerTarget.page}
          initialSpreadSide={readerTarget.spreadSide}
          passageOutlineBox={readerTarget.passageOutlineBox}
          highlightBoxes={readerTarget.highlightBoxes}
          isLocalAvailable={isLocal(mat.id)}
          backLabel={readerTarget.returnView === 'ask' ? 'Results' : 'Books'}
          onBack={() => {
            onSetExpanded(false);
            setReaderState({ askRef: askSelection, target: null });
          }}
          isExpanded={isExpanded}
          onToggleExpand={() => onSetExpanded(!isExpanded)}
          onExpand={() => onSetExpanded(true)}
          onPageChange={handleReaderPageChange}
        />
      );
    }
  }

  // Ask results view (option(s) / word / multi)
  if (activeAsk) {
    const isLoadingOptions =
      (activeAsk.kind === 'options' ||
        (activeAsk.kind === 'multi' && activeAsk.optionLabels.length > 0)) &&
      !optionsBySubject[activeAsk.subject];

    const glossaryCutoutItem = glossaryMatch
      ? buildGlossaryCutoutItem(glossaryMatch, 'gloss')
      : null;

    const multiTotal =
      activeAsk.kind === 'multi'
        ? activeAsk.optionLabels.length + activeAsk.words.length
        : 0;

    const askHeaderTitle =
      activeAsk.kind === 'options'
        ? activeAsk.optionLabels.length === 1
          ? `Option ${activeAsk.optionLabels[0].toUpperCase()}`
          : `${activeAsk.optionLabels.length} options`
        : activeAsk.kind === 'multi'
          ? `${multiTotal} selected`
          : `“${activeAsk.query}”`;
    const askOriginChip = !isAskForCurrentQuestion
      ? `${activeAsk.subject === 'Biology' ? 'BIO' : 'CHEM'} ${activeAsk.questionId.replace(/^[A-Za-z_]+/u, '')}`
      : null;

    return (
      <div className="books-panel">
        <div className="books-ask-header">
          <div className="books-ask-header-left">
            <button
              type="button"
              onClick={onClearAskSelection}
              aria-label="Back to books"
              data-tooltip="Books"
              className="books-icon-action"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5 shrink-0" />
            </button>
            <span className="books-ask-header-title" lang="sk">
              {askHeaderTitle}
            </span>
          </div>
          {askOriginChip && (
            <span className="books-ask-origin-chip" title="From a previously viewed question">
              {askOriginChip}
            </span>
          )}
        </div>

        <div className="books-scroll-wrap">
        <div
          ref={scrollAreaRef}
          onScroll={updateScrollEdges}
          className="books-scroll-area"
        >
          {activeAsk.kind === 'options' && (
            <div className="books-ask-stack">
              {isLoadingOptions ? (
                <div className="books-status-note">Loading option explanations…</div>
              ) : (
                optionCutouts.map((opt) => (
                  <AskOptionResultCard
                    key={opt.label}
                    option={opt}
                    subject={activeAsk.subject}
                    questionId={activeAsk.questionId}
                    isLocalAvailable={opt.cutout ? isLocal(opt.cutout.materialId) : false}
                    onOpenPage={openPageFromAsk}
                  />
                ))
              )}
            </div>
          )}

          {activeAsk.kind === 'word' && (
            <div
              className="books-ask-stack"
              onPointerEnter={() =>
                emitAskHoverPreview({
                  kind: 'word',
                  subject: activeAsk.subject,
                  questionId: activeAsk.questionId,
                  query: activeAsk.query,
                })
              }
              onPointerLeave={() => emitAskHoverPreview(null)}
            >
              {glossaryMatch ? (
                <div className="books-result-card books-result-card-expanded">
                  <div className="books-result-header">
                    <span className="books-glossary-badge">Glossary</span>
                    <span className="books-result-text" lang="sk">
                      {glossaryMatch.term}
                    </span>
                  </div>
                  <div className="books-result-drawer books-result-drawer-open">
                    <div className="books-result-drawer-inner">
                      <div className="books-result-body">
                        <p className="books-glossary-def" lang="sk">
                          {renderRoundedWordHighlights(glossaryMatch.definition, activeAsk.query)}
                        </p>
                        {glossaryCutoutItem && (
                          <PdfCutoutCard
                            item={glossaryCutoutItem}
                            badgeLabel="Definition"
                            isLocalAvailable={isLocal(glossaryCutoutItem.materialId)}
                            onOpenPage={openPageFromAsk}
                            hideAnchorText
                            compact
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="books-result-card books-result-card-expanded">
                  <div className="books-result-header">
                    <span className="books-result-text" lang="sk">
                      “{activeAsk.query}”
                    </span>
                  </div>
                  <div className="books-result-drawer books-result-drawer-open">
                    <div className="books-result-drawer-inner">
                      <div className="books-result-body">
                        <p className="books-option-explanation" lang="sk">
                          {isWordSearching
                            ? 'Searching textbooks…'
                            : wordCutouts.length > 0
                              ? `${wordCutouts.length} matching passage${wordCutouts.length > 1 ? 's' : ''}`
                              : searchIndex
                                ? 'No book matches found'
                                : 'Full-text search index is only available when local study materials are served.'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {glossaryMatch && (
                <div className="books-subsection-label">
                  {isWordSearching
                    ? 'Searching textbooks…'
                    : wordCutouts.length > 0
                      ? `In the books (${wordCutouts.length})`
                      : 'No additional passages found'}
                </div>
              )}

              {wordCutouts.map((item) => (
                <PdfCutoutCard
                  key={item.id}
                  item={item}
                  badgeLabel="Match"
                  isLocalAvailable={isLocal(item.materialId)}
                  onOpenPage={openPageFromAsk}
                  highlightQuery={activeAsk.query}
                  compact
                />
              ))}
            </div>
          )}

          {activeAsk.kind === 'multi' && (
            <div className="books-ask-stack">
              {activeAsk.optionLabels.length > 0 &&
                (isLoadingOptions ? (
                  <div className="books-status-note">Loading option explanations…</div>
                ) : (
                  optionCutouts.map((opt) => (
                    <AskOptionResultCard
                      key={opt.label}
                      option={opt}
                      subject={activeAsk.subject}
                      questionId={activeAsk.questionId}
                      isLocalAvailable={opt.cutout ? isLocal(opt.cutout.materialId) : false}
                      onOpenPage={openPageFromAsk}
                    />
                  ))
                ))}

              {activeAsk.words.map((word) => {
                const match = lookupGlossaryTerm(glossary, word);
                const cut = match ? buildGlossaryCutoutItem(match, 'multi-gloss') : null;
                const searchHits =
                  multiWordSearchState.key === multiWordsKey
                    ? (multiWordSearchState.byWord[word] ?? [])
                    : [];
                return (
                  <div key={word} className="books-ask-stack">
                    <div
                      className="books-result-card books-result-card-expanded"
                      onPointerEnter={() =>
                        emitAskHoverPreview({
                          kind: 'word',
                          subject: activeAsk.subject,
                          questionId: activeAsk.questionId,
                          query: word,
                        })
                      }
                      onPointerLeave={() => emitAskHoverPreview(null)}
                    >
                      <div className="books-result-header">
                        {match ? (
                          <>
                            <span className="books-glossary-badge">Glossary</span>
                            <span className="books-result-text" lang="sk">
                              {match.term}
                            </span>
                          </>
                        ) : (
                          <span className="books-result-text" lang="sk">
                            “{word}”
                          </span>
                        )}
                      </div>
                      <div className="books-result-drawer books-result-drawer-open">
                        <div className="books-result-drawer-inner">
                          <div className="books-result-body">
                            <p className={match ? 'books-glossary-def' : 'books-option-explanation'} lang="sk">
                              {match
                                ? renderRoundedWordHighlights(match.definition, word)
                                : searchHits.length > 0
                                  ? `${searchHits.length} matching passage${searchHits.length > 1 ? 's' : ''} in textbooks.`
                                  : 'No glossary entry found for this word.'}
                            </p>
                            {cut && (
                              <PdfCutoutCard
                                item={cut}
                                badgeLabel="Definition"
                                isLocalAvailable={isLocal(cut.materialId)}
                                onOpenPage={openPageFromAsk}
                                hideAnchorText
                                compact
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {searchHits.map((item) => (
                      <PdfCutoutCard
                        key={item.id}
                        item={item}
                        badgeLabel="Match"
                        isLocalAvailable={isLocal(item.materialId)}
                        onOpenPage={openPageFromAsk}
                        highlightQuery={word}
                        compact
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div
          className={`history-scroll-shades books-scroll-shades ${
            scrollEdges.top ? 'history-scroll-shades-top' : ''
          } ${scrollEdges.bottom ? 'history-scroll-shades-bottom' : ''}`.trim()}
          aria-hidden="true"
        />
        </div>
      </div>
    );
  }

  // Default shelf view (search + sleek book cover grid + compact notes list)
  const shelfCountLabel =
    filteredBooks.length > 0 && filteredNotes.length > 0
      ? `${filteredBooks.length} books · ${filteredNotes.length} notes`
      : filteredBooks.length > 0
        ? `${filteredBooks.length} ${filteredBooks.length === 1 ? 'book' : 'books'}`
        : filteredNotes.length > 0
          ? `${filteredNotes.length} ${filteredNotes.length === 1 ? 'note' : 'notes'}`
          : '';
  const hasShelfTermHits =
    debouncedSearchQuery.length >= 2 && (glossaryMatch !== null || wordCutouts.length > 0);
  const showShelfSearching =
    (isSearchPendingDebounce || isWordSearching) &&
    !hasShelfTermHits &&
    filteredBooks.length === 0 &&
    filteredNotes.length === 0;

  return (
    <div className="books-panel">
      <div className="books-header">
        <div className="books-search-bar">
          <SearchIcon className="books-search-icon h-4 w-4" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search books, terms, passages…"
            aria-label="Search books and terms"
            className="books-search-input"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear book search"
              className="books-search-clear"
            >
              <CloseIcon className="h-3 w-3" strokeWidth={2.5} />
            </button>
          )}
        </div>

        <div className="books-filter-row">
          <div className="books-filter-pills" role="group" aria-label="Filter books by subject">
            {(
              [
                { value: 'all', label: 'All' },
                { value: 'Biology', label: 'Bio' },
                { value: 'Chemistry', label: 'Chem' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                aria-pressed={subjectFilter === tab.value}
                onClick={() => setSubjectFilter(tab.value)}
                className="books-filter-pill"
              >
                {tab.label}
              </button>
            ))}
          </div>

          {shelfCountLabel && (
            <span className="books-filter-count">{shelfCountLabel}</span>
          )}
        </div>
      </div>

      <div className="books-scroll-wrap">
      <div
        ref={scrollAreaRef}
        onScroll={updateScrollEdges}
        className="books-scroll-area"
      >
        {debouncedSearchQuery.length >= 2 && glossaryMatch && (
          <div className="books-glossary-card">
            <div className="books-glossary-head">
              <span className="books-glossary-badge">Glossary</span>
              <span className="books-glossary-term" lang="sk">
                {glossaryMatch.term}
              </span>
            </div>
            <p className="books-glossary-def" lang="sk">
              {renderRoundedWordHighlights(glossaryMatch.definition, debouncedSearchQuery)}
            </p>
            {glossaryMatch.materialId && glossaryMatch.pdfPage && (
              <button
                type="button"
                onClick={() =>
                  setReaderState({
                    askRef: askSelection,
                    target: {
                      materialId: glossaryMatch.materialId!,
                      page: glossaryMatch.pdfPage!,
                      spreadSide: glossaryMatch.spreadSide,
                      highlightBoxes: glossaryMatch.wordBox ? [glossaryMatch.wordBox] : undefined,
                      returnView: 'shelf',
                    },
                  })
                }
                className="books-glossary-jump"
              >
                <LearnIcon className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Open {getStudyMaterialById(glossaryMatch.materialId)?.shortTitle ?? 'book'} p.{' '}
                  {glossaryMatch.printedPage ?? glossaryMatch.pdfPage}
                </span>
              </button>
            )}
          </div>
        )}

        {debouncedSearchQuery.length >= 2 && wordCutouts.length > 0 && (
          <div className="books-search-hits">
            <div className="books-subsection-label">
              Passages matching “{debouncedSearchQuery}” ({Math.min(wordCutouts.length, 3)})
            </div>
            {wordCutouts.slice(0, 3).map((item) => (
              <PdfCutoutCard
                key={item.id}
                item={item}
                badgeLabel="Match"
                isLocalAvailable={isLocal(item.materialId)}
                onOpenPage={openPageFromShelf}
                highlightQuery={debouncedSearchQuery}
                compact
              />
            ))}
          </div>
        )}

        {showShelfSearching && (
          <div className="books-status-note">Searching textbooks…</div>
        )}

        {filteredBooks.length === 0 && filteredNotes.length === 0 ? (
          !hasShelfTermHits && !showShelfSearching ? (
            <div className="books-empty-state">
              No books, notes, or passages match “{searchQuery.trim()}”.
            </div>
          ) : null
        ) : (
          <>
            {filteredBooks.length > 0 && (
              <>
                {hasShelfTermHits && (
                  <div className="books-section-divider" role="separator">
                    <span>Books</span>
                  </div>
                )}
                <div className="books-cover-grid" role="list" aria-label="Study books">
                  {filteredBooks.map((book) => (
                    <BookShelfCard
                      key={book.id}
                      book={book}
                      isLocalAvailable={isLocal(book.id)}
                      onOpen={handleOpenBookFromShelf}
                    />
                  ))}
                </div>
              </>
            )}

            {filteredNotes.length > 0 && (
              <>
                <div className="books-section-divider" role="separator">
                  <span>Notes ({filteredNotes.length})</span>
                </div>
                <div className="books-notes-list" role="list" aria-label="Study notes">
                  {filteredNotes.map((note) => (
                    <NoteShelfRow
                      key={note.id}
                      book={note}
                      isLocalAvailable={isLocal(note.id)}
                      availabilityKnown={availabilityKnown}
                      onOpen={handleOpenBookFromShelf}
                    />
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
      <div
        className={`history-scroll-shades books-scroll-shades ${
          scrollEdges.top ? 'history-scroll-shades-top' : ''
        } ${scrollEdges.bottom ? 'history-scroll-shades-bottom' : ''}`.trim()}
        aria-hidden="true"
      />
      </div>
    </div>
  );
});
