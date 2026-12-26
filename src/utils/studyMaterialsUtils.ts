import type {
  StudyMaterial,
  StudyMaterialCategory,
  StudyMaterialLink,
  Subject,
} from '../types.ts';
import { foldDiacritics } from './studyAskUtils.ts';

export const STUDY_CATEGORY_LABELS: Record<StudyMaterialCategory, string> = {
  textbook: 'Textbooks',
  supplement: 'Supplements',
  'textbook-legacy': 'Older editions',
  notes: 'RP Notes',
  map: 'Mind maps',
  exercises: 'Exercises',
  questions: 'Questions',
};

export const STUDY_CATEGORY_BADGE_LABELS: Record<StudyMaterialCategory, string> = {
  textbook: 'Textbook',
  supplement: 'Supplement',
  'textbook-legacy': 'Older ed.',
  notes: 'Notes',
  map: 'Map',
  exercises: 'Exercises',
  questions: 'Questions',
};

export const formatStudyFileSize = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  const mb = bytes / (1024 * 1024);
  if (mb >= 10) return `${mb.toFixed(0)} MB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} KB`;
};

const getDefaultBaseUrl = (): string =>
  (import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

export const getLocalStudyPdfUrl = (
  materialId: string,
  pdfPage?: number,
  baseUrl = getDefaultBaseUrl(),
): string => {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const path = `${normalizedBase}study-materials/${encodeURIComponent(materialId)}.pdf`;
  if (pdfPage && Number.isInteger(pdfPage) && pdfPage >= 1) {
    return `${path}#page=${pdfPage}`;
  }
  return path;
};

export const getStudyManifestUrl = (baseUrl = getDefaultBaseUrl()): string => {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}study-materials/_availability.json`;
};

export const getStudySearchIndexUrl = (baseUrl = getDefaultBaseUrl()): string => {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}study-materials/.bbox-cache/_search_index.json`;
};

export const getStudyBboxDocUrl = (
  materialId: string,
  baseUrl = getDefaultBaseUrl(),
): string => {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}study-materials/.bbox-cache/${encodeURIComponent(materialId)}.json`;
};

export const getDriveStudyUrl = (driveId: string): string =>
  `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/view`;

export const formatStudyPageRange = (
  pdfStart: number,
  pdfEnd: number,
  printedStart?: number,
  printedEnd?: number,
  spreadSide?: StudyMaterialLink['spreadSide'],
): { primary: string; secondary: string | null } => {
  const pdfLabel =
    pdfStart === pdfEnd ? `PDF p. ${pdfStart}` : `PDF pp. ${pdfStart}–${pdfEnd}`;
  const sideLabel =
    spreadSide === 'left'
      ? ' (left)'
      : spreadSide === 'right'
        ? ' (right)'
        : '';

  if (printedStart !== undefined) {
    const pEnd = printedEnd ?? printedStart;
    const printedLabel =
      printedStart === pEnd ? `Book p. ${printedStart}` : `Book pp. ${printedStart}–${pEnd}`;
    return {
      primary: `${printedLabel}${sideLabel}`,
      secondary: pdfLabel,
    };
  }

  return {
    primary: `${pdfLabel}${sideLabel}`,
    secondary: null,
  };
};

const haystackCache = new WeakMap<StudyMaterial, string>();

const getMaterialHaystack = (item: StudyMaterial): string => {
  const cached = haystackCache.get(item);
  if (cached !== undefined) return cached;
  const normalized = foldDiacritics(
    [
      item.title,
      item.shortTitle,
      item.groupLabel,
      item.subject,
      STUDY_CATEGORY_LABELS[item.category],
      ...item.toc.map((t) => `${t.section} ${t.title}`),
    ].join(' '),
  );
  haystackCache.set(item, normalized);
  return normalized;
};

export const filterStudyMaterials = (
  materials: readonly StudyMaterial[],
  options: {
    subject: Subject | 'all';
    category: StudyMaterialCategory | 'all';
    query: string;
  },
): StudyMaterial[] => {
  const q = foldDiacritics(options.query.trim());
  return materials.filter((item) => {
    if (options.subject !== 'all' && item.subject !== options.subject) return false;
    if (options.category !== 'all' && item.category !== options.category) return false;
    if (!q) return true;
    return getMaterialHaystack(item).includes(q);
  });
};

export const sortStudyLinks = (links: readonly StudyMaterialLink[]): StudyMaterialLink[] =>
  [...links].sort((a, b) => {
    if (a.role !== b.role) return a.role === 'primary' ? -1 : 1;
    return 0;
  });

export const fetchLocalStudyAvailability = async (): Promise<Set<string>> => {
  try {
    const res = await fetch(getStudyManifestUrl(), { cache: 'no-store' });
    if (!res.ok) return new Set<string>();
    const ct = res.headers.get('content-type') ?? '';
    if (!ct.includes('json')) return new Set<string>();
    const data = (await res.json()) as { availableIds?: unknown };
    if (!Array.isArray(data.availableIds)) return new Set<string>();
    return new Set(data.availableIds.filter((x): x is string => typeof x === 'string'));
  } catch {
    return new Set<string>();
  }
};
