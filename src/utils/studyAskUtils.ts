import type {
  AskHoverPreviewDetail,
  QuestionStudyOptionLinksMap,
  StudyBboxPage,
  StudyCropBox,
  StudyGlossaryEntry,
  StudyGlossaryPayload,
  StudyLinkCropEntry,
  StudyMaterial,
  StudyMaterialLink,
  StudySearchIndexPayload,
  Subject,
} from '../types.ts';

export const ASK_HOVER_PREVIEW_EVENT = 'sito:ask-hover-preview';

export const emitAskHoverPreview = (detail: AskHoverPreviewDetail): void => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<AskHoverPreviewDetail>(ASK_HOVER_PREVIEW_EVENT, { detail }));
};

export const foldDiacritics = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export const normalizeLookupText = (value: string): string => foldDiacritics(value).trim();

const STEM_PREFIX_LEN = 5;

interface GlossaryPrefixIndex {
  byPrefix: Map<string, Array<{ alias: string; targetKey: string }>>;
}

const glossaryIndexCache = new WeakMap<StudyGlossaryPayload, GlossaryPrefixIndex>();

const getGlossaryPrefixIndex = (glossary: StudyGlossaryPayload): GlossaryPrefixIndex => {
  let cached = glossaryIndexCache.get(glossary);
  if (!cached) {
    const byPrefix = new Map<string, Array<{ alias: string; targetKey: string }>>();
    for (const [alias, targetKey] of Object.entries(glossary.aliasIndex)) {
      if (alias.length < STEM_PREFIX_LEN) continue;
      const prefix = alias.slice(0, STEM_PREFIX_LEN);
      const bucket = byPrefix.get(prefix);
      if (bucket) bucket.push({ alias, targetKey });
      else byPrefix.set(prefix, [{ alias, targetKey }]);
    }
    cached = { byPrefix };
    glossaryIndexCache.set(glossary, cached);
  }
  return cached;
};

const searchTokenPrefixCache = new WeakMap<StudySearchIndexPayload, Map<string, string[]>>();

const getSearchTokenPrefixIndex = (searchIndex: StudySearchIndexPayload): Map<string, string[]> => {
  let cached = searchTokenPrefixCache.get(searchIndex);
  if (!cached) {
    cached = new Map<string, string[]>();
    for (const token of Object.keys(searchIndex.tokens)) {
      if (token.length < STEM_PREFIX_LEN) continue;
      const prefix = token.slice(0, STEM_PREFIX_LEN);
      const bucket = cached.get(prefix);
      if (bucket) bucket.push(token);
      else cached.set(prefix, [token]);
    }
    searchTokenPrefixCache.set(searchIndex, cached);
  }
  return cached;
};

export const isGlossarySearchableToken = (
  rawWord: string,
  glossary: StudyGlossaryPayload,
): boolean => {
  const norm = foldDiacritics(rawWord);
  if (norm.length < 3) return false;
  if (glossary.aliasIndex[norm]) return true;
  if (norm.length >= 6) {
    const stem = norm.slice(0, Math.max(STEM_PREFIX_LEN, norm.length - 3));
    const bucket = getGlossaryPrefixIndex(glossary).byPrefix.get(norm.slice(0, STEM_PREFIX_LEN));
    if (!bucket) return false;
    for (const { alias } of bucket) {
      if (
        Math.abs(alias.length - norm.length) <= 4 &&
        (alias.startsWith(stem) || norm.startsWith(alias.slice(0, Math.max(STEM_PREFIX_LEN, alias.length - 2))))
      ) {
        return true;
      }
    }
  }
  return false;
};

export const buildGlossaryCutoutItem = (
  entry: StudyGlossaryEntry,
  idPrefix = 'gloss',
): ResolvedCutoutItem | null => {
  if (!entry.materialId || !entry.pdfPage || !entry.box) return null;
  return {
    id: `${idPrefix}-${entry.term}`,
    materialId: entry.materialId,
    pdfPageStart: entry.pdfPage,
    pdfPageEnd: entry.pdfPage,
    printedPageStart: entry.printedPage,
    spreadSide: entry.spreadSide,
    section: entry.section ?? entry.term,
    role: 'primary',
    matchBadge: 'exact',
    startAnchor: entry.definition,
    endAnchor: '',
    boxes: [entry.box],
    highlightBoxes: entry.wordBox ? [entry.wordBox] : undefined,
  };
};

export const tokenizeLookupQuery = (value: string): string[] =>
  normalizeLookupText(value)
    .split(/[^a-z0-9]+/u)
    .filter((tok) => tok.length >= 2);

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

export interface ResolvedCutoutItem {
  id: string;
  materialId: string;
  pdfPageStart: number;
  pdfPageEnd: number;
  printedPageStart?: number;
  spreadSide?: 'left' | 'right' | 'both';
  section: string;
  role: 'primary' | 'supplementary' | 'option' | 'search';
  matchBadge?: 'exact' | 'related' | 'fuzzy' | 'question-fallback' | 'page-fallback';
  startAnchor: string;
  endAnchor: string;
  note?: string;
  boxes: StudyCropBox[];
  highlightBoxes?: StudyCropBox[];
}

export interface ResolvedOptionCutout {
  label: string;
  text: string;
  isCorrect: boolean;
  explanation: string;
  cutout: ResolvedCutoutItem | null;
}

export interface RankedBookSearchHit {
  materialId: string;
  page: number;
  score: number;
  isFromCurrentQuestion: boolean;
  matchedTokens: string[];
}

export const resolveQuestionCutoutItems = (
  links: readonly StudyMaterialLink[],
  crops: readonly StudyLinkCropEntry[] | undefined,
  materialsById: ReadonlyMap<string, StudyMaterial>,
): ResolvedCutoutItem[] => {
  const seen = new Set<string>();
  const items: ResolvedCutoutItem[] = [];

  links.forEach((link, idx) => {
    const mat = materialsById.get(link.materialId);
    if (!mat) return;
    const dedupeKey = `${link.materialId}:${link.pdfPageStart}:${link.pdfPageEnd}:${link.spreadSide ?? ''}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    const cropEntry = crops?.find((c) => c.linkIndex === idx && c.materialId === link.materialId);
    const defaultBox: StudyCropBox = {
      page: link.pdfPageStart,
      x: mat.isSpread && link.spreadSide === 'right' ? 0.485 : 0,
      y: 0,
      w: mat.isSpread && (link.spreadSide === 'left' || link.spreadSide === 'right') ? 0.515 : 1,
      h: 1,
    };

    items.push({
      id: `q-${idx}-${link.materialId}-${link.pdfPageStart}`,
      materialId: link.materialId,
      pdfPageStart: link.pdfPageStart,
      pdfPageEnd: link.pdfPageEnd,
      printedPageStart: link.printedPageStart,
      spreadSide: link.spreadSide,
      section: link.section,
      role: link.role,
      matchBadge: cropEntry?.matchQuality,
      startAnchor: link.startAnchor,
      endAnchor: link.endAnchor,
      note: link.note,
      boxes: cropEntry && cropEntry.boxes.length > 0 ? cropEntry.boxes : [defaultBox],
    });
  });

  // Sort primary first
  items.sort((a, b) => {
    if (a.role === b.role) return 0;
    return a.role === 'primary' ? -1 : 1;
  });

  return items;
};

export const resolveOptionsCutoutItems = (
  optionMap: QuestionStudyOptionLinksMap | undefined,
  questionId: string,
  optionLabels: readonly string[],
  optionTexts: Readonly<Record<string, string>>,
  materialsById: ReadonlyMap<string, StudyMaterial>,
): ResolvedOptionCutout[] => {
  const qEntry = optionMap?.[questionId];
  return optionLabels.map((label) => {
    const entry = qEntry?.[label];
    if (!entry) {
      return {
        label,
        text: optionTexts[label] ?? '',
        isCorrect: false,
        explanation: 'Vysvetlenie pre túto možnosť sa nepodarilo načítať.',
        cutout: null,
      };
    }

    const firstLink = entry.links[0];
    const mat = firstLink ? materialsById.get(firstLink.materialId) : undefined;
    const cutout: ResolvedCutoutItem | null =
      firstLink && mat
        ? {
            id: `opt-${questionId}-${label}-${firstLink.materialId}-${firstLink.pdfPageStart}`,
            materialId: firstLink.materialId,
            pdfPageStart: firstLink.pdfPageStart,
            pdfPageEnd: firstLink.pdfPageEnd,
            printedPageStart: firstLink.printedPageStart,
            spreadSide: firstLink.spreadSide,
            section: firstLink.section ?? '',
            role: 'option',
            matchBadge: firstLink.matchType,
            startAnchor: firstLink.startAnchor ?? '',
            endAnchor: firstLink.endAnchor ?? '',
            boxes: firstLink.boxes,
          }
        : null;

    return {
      label,
      text: optionTexts[label] ?? '',
      isCorrect: entry.isCorrect,
      explanation: entry.explanation,
      cutout,
    };
  });
};

export const lookupGlossaryTerm = (
  glossary: StudyGlossaryPayload | null,
  rawQuery: string,
): StudyGlossaryEntry | null => {
  if (!glossary) return null;
  const cleaned = normalizeLookupText(rawQuery);
  if (!cleaned || cleaned.length < 2) return null;

  // 1. Direct normalized key or alias match
  const underscored = cleaned.replace(/\s+/gu, '_');
  if (glossary.entries[underscored]) return glossary.entries[underscored];
  const exactAliasKey = glossary.aliasIndex[cleaned];
  if (exactAliasKey && glossary.entries[exactAliasKey]) {
    return glossary.entries[exactAliasKey];
  }

  // 2. Single-token matching across multi-word selection or Slovak prefix stemming
  const tokens = tokenizeLookupQuery(cleaned);
  for (const tok of tokens) {
    const key = glossary.aliasIndex[tok];
    if (key && glossary.entries[key]) return glossary.entries[key];
  }

  // 3. Prefix fallback for inflected Slovak forms not listed verbatim in aliases
  if (tokens.length === 1 && tokens[0].length >= STEM_PREFIX_LEN) {
    const needle = tokens[0];
    const stem = needle.slice(0, Math.max(STEM_PREFIX_LEN, needle.length - 3));
    const bucket = getGlossaryPrefixIndex(glossary).byPrefix.get(needle.slice(0, STEM_PREFIX_LEN));
    if (bucket) {
      let bestKey: string | null = null;
      let bestDiff = Number.POSITIVE_INFINITY;
      for (const { alias, targetKey } of bucket) {
        if (
          alias.startsWith(stem) ||
          needle.startsWith(alias.slice(0, Math.max(STEM_PREFIX_LEN, alias.length - 2)))
        ) {
          const diff = Math.abs(alias.length - needle.length);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestKey = targetKey;
          }
        }
      }
      if (bestKey && glossary.entries[bestKey]) return glossary.entries[bestKey];
    }
  }

  return null;
};

export const searchStudyIndex = (
  searchIndex: StudySearchIndexPayload | null,
  rawQuery: string,
  options: {
    subject: Subject;
    currentLinks?: readonly StudyMaterialLink[];
    materialsById: ReadonlyMap<string, StudyMaterial>;
    limit?: number;
  },
): RankedBookSearchHit[] => {
  if (!searchIndex) return [];
  const queryTokens = Array.from(new Set(tokenizeLookupQuery(rawQuery)));
  if (queryTokens.length === 0) return [];
  const limit = options.limit ?? 8;

  const currentLinkedPages = new Set<string>();
  const currentLinkedMats = new Set<string>();
  for (const l of options.currentLinks ?? []) {
    currentLinkedMats.add(l.materialId);
    for (let p = l.pdfPageStart; p <= l.pdfPageEnd; p += 1) {
      currentLinkedPages.add(`${l.materialId}:${p}`);
    }
  }

  // Gather candidate tokens including simple prefix matches for Slovak inflections
  const prefixIndex = getSearchTokenPrefixIndex(searchIndex);
  const pageAgg = new Map<
    string,
    { materialId: string; page: number; exactHits: number; prefixHits: number; matched: Set<string> }
  >();

  for (const qt of queryTokens) {
    const matchedForms: Array<{ tok: string; exact: boolean }> = [];
    if (searchIndex.tokens[qt]) {
      matchedForms.push({ tok: qt, exact: true });
    }
    if (qt.length >= STEM_PREFIX_LEN) {
      const stem = qt.slice(0, Math.max(STEM_PREFIX_LEN, qt.length - 2));
      const bucket = prefixIndex.get(qt.slice(0, STEM_PREFIX_LEN));
      if (bucket) {
        let added = 0;
        for (const candidate of bucket) {
          if (candidate === qt) continue;
          if (candidate.startsWith(stem) && candidate.length <= qt.length + 5) {
            matchedForms.push({ tok: candidate, exact: false });
            added += 1;
            if (added >= 10) break;
          }
        }
      }
    }

    for (const mf of matchedForms) {
      const postings = searchIndex.tokens[mf.tok];
      if (!postings) continue;
      for (const row of postings) {
        const materialId = searchIndex.materials[row[0]];
        if (!materialId) continue;
        for (let i = 1; i < row.length; i += 1) {
          const page = row[i];
          const sig = `${materialId}:${page}`;
          let agg = pageAgg.get(sig);
          if (!agg) {
            agg = {
              materialId,
              page,
              exactHits: 0,
              prefixHits: 0,
              matched: new Set<string>(),
            };
            pageAgg.set(sig, agg);
          }
          if (mf.exact) agg.exactHits += 1;
          else agg.prefixHits += 1;
          agg.matched.add(mf.tok);
        }
      }
    }
  }

  const hits: RankedBookSearchHit[] = [];
  for (const agg of pageAgg.values()) {
    const mat = options.materialsById.get(agg.materialId);
    if (!mat) continue;
    const isExactPage = currentLinkedPages.has(`${agg.materialId}:${agg.page}`);
    const isSameBook = currentLinkedMats.has(agg.materialId);
    const isSameSubject = mat.subject === options.subject;
    const isTextbook = mat.category === 'textbook' || mat.category === 'supplement';

    let score = agg.exactHits * 10 + agg.prefixHits * 4 + agg.matched.size * 6;
    if (isExactPage) score += 100;
    else if (isSameBook) score += 35;
    if (isSameSubject) score += 18;
    if (isTextbook) score += 14;

    hits.push({
      materialId: agg.materialId,
      page: agg.page,
      score,
      isFromCurrentQuestion: isExactPage,
      matchedTokens: Array.from(agg.matched),
    });
  }

  hits.sort((a, b) => b.score - a.score || a.materialId.localeCompare(b.materialId) || a.page - b.page);
  return hits.slice(0, limit);
};

export interface PageWordMatchResult {
  cropBox: StudyCropBox;
  highlightBoxes: StudyCropBox[];
  snippet: string;
  spreadSide?: 'left' | 'right';
}

export const findWordHighlightBoxesInPage = (
  pageDoc: StudyBboxPage,
  rawQuery: string,
  isSpread: boolean,
): PageWordMatchResult | null => {
  const queryTokens = tokenizeLookupQuery(rawQuery);
  if (queryTokens.length === 0) return null;
  const stems = queryTokens.map((t) => (t.length >= 5 ? t.slice(0, Math.max(5, t.length - 2)) : t));

  const matchesWord = (wordText: string): boolean => {
    const clean = normalizeLookupText(wordText).replace(/^[^a-z0-9]+|[^a-z0-9]+$/gu, '');
    if (!clean) return false;
    for (let i = 0; i < queryTokens.length; i += 1) {
      if (clean === queryTokens[i]) return true;
      if (stems[i].length >= 5 && clean.startsWith(stems[i])) return true;
    }
    return false;
  };

  // Pick the block with the most matching words (preferring prose paragraphs over tiny labels)
  let bestBlockIdx = -1;
  let bestScore = -1;
  let bestWordBoxes: StudyCropBox[] = [];

  for (let bi = 0; bi < pageDoc.blocks.length; bi += 1) {
    const blk = pageDoc.blocks[bi];
    const matched: StudyCropBox[] = [];
    for (const w of blk.words) {
      if (matchesWord(w.t)) {
        const wx = round4(clamp01(w.x - 0.002));
        const wy = round4(clamp01(w.y - 0.002));
        matched.push({
          page: pageDoc.page,
          x: wx,
          y: wy,
          w: round4(Math.min(1 - wx, w.w + 0.004)),
          h: round4(Math.min(1 - wy, w.h + 0.004)),
        });
      }
    }
    if (matched.length === 0) continue;
    const lenBonus = blk.text.length >= 50 && blk.text.length <= 600 ? 3 : 0;
    const score = matched.length * 10 + lenBonus;
    if (score > bestScore) {
      bestScore = score;
      bestBlockIdx = bi;
      bestWordBoxes = matched.slice(0, 12);
    }
  }

  if (bestBlockIdx < 0 || bestWordBoxes.length === 0) return null;
  const blk = pageDoc.blocks[bestBlockIdx];
  const spreadSide: 'left' | 'right' | undefined = isSpread
    ? blk.x + blk.w * 0.5 < 0.5
      ? 'left'
      : 'right'
    : undefined;
  const xLo = spreadSide === 'right' ? 0.485 : 0;
  const xHi = spreadSide === 'left' ? 0.515 : 1;

  // Build readable full-column cutout centered vertically on the first matched word
  const first = bestWordBoxes[0];
  let y0 = Math.min(...bestWordBoxes.map((b) => b.y));
  let y1 = Math.max(...bestWordBoxes.map((b) => b.y + b.h));
  const minH = 0.11;
  if (y1 - y0 < minH) {
    const extra = (minH - (y1 - y0)) * 0.5;
    y0 -= extra;
    y1 += extra;
  }
  const cx0 = round4(Math.max(xLo, Math.min(xHi, blk.x - 0.01)));
  const cy0 = round4(clamp01(y0 - 0.014));
  const cx1 = round4(Math.max(cx0 + 0.001, Math.min(xHi, blk.x + blk.w + 0.01)));
  const cy1 = round4(Math.max(cy0 + 0.001, clamp01(y1 + 0.014)));

  return {
    cropBox: {
      page: pageDoc.page,
      x: cx0,
      y: cy0,
      w: round4(Math.min(1 - cx0, cx1 - cx0)),
      h: round4(Math.min(1 - cy0, cy1 - cy0)),
    },
    highlightBoxes: bestWordBoxes.length > 0 ? bestWordBoxes : [first],
    snippet: blk.text.replace(/\s+/gu, ' ').slice(0, 180),
    spreadSide,
  };
};

export const findSectionForPdfPage = (material: StudyMaterial, pdfPage: number): string => {
  let best = '';
  let bestSpan = Number.POSITIVE_INFINITY;
  for (const entry of material.toc) {
    const end = entry.pdfPageEnd ?? entry.pdfPageStart;
    if (pdfPage >= entry.pdfPageStart && pdfPage <= end) {
      const span = end - entry.pdfPageStart;
      if (span <= bestSpan) {
        bestSpan = span;
        best = entry.section ? `${entry.section} ${entry.title}` : entry.title;
      }
    }
  }
  return best || material.shortTitle;
};

export interface BookCoverStyle {
  accentClass: string;
  eyebrow: string;
  volumeBadge: string | null;
}

export const getBookCoverStyle = (material: StudyMaterial): BookCoverStyle => {
  const numMatch = material.shortTitle.match(/\b(\d+)\b/);
  const volumeBadge = numMatch ? numMatch[1] : null;
  const accentClass =
    material.category === 'supplement'
      ? 'book-cover-supplement'
      : material.category === 'textbook-legacy'
        ? 'book-cover-legacy'
        : material.subject === 'Biology'
          ? 'book-cover-bio'
          : 'book-cover-chem';

  const eyebrow =
    material.category === 'notes'
      ? 'RP Notes'
      : material.category === 'supplement'
        ? 'Supplement'
        : material.category === 'textbook-legacy'
          ? 'Older Edition'
          : material.subject === 'Biology'
            ? 'Biology'
            : 'Chemistry';

  return { accentClass, eyebrow, volumeBadge };
};
