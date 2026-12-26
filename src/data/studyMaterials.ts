import studyCatalogJson from './studyCatalog.json' with { type: 'json' };
import type {
  QuestionStudyLinksMap,
  QuestionStudyOptionLinksMap,
  StudyBboxDocument,
  StudyGlossaryPayload,
  StudySearchIndexPayload,
  StudyMaterial,
  Subject,
} from '../types.ts';
import {
  getStudyBboxDocUrl,
  getStudySearchIndexUrl,
} from '../utils/studyMaterialsUtils.ts';

export const STUDY_MATERIALS: StudyMaterial[] = studyCatalogJson as StudyMaterial[];

export const STUDY_MATERIAL_BY_ID: ReadonlyMap<string, StudyMaterial> = new Map(
  STUDY_MATERIALS.map((item) => [item.id, item] as const),
);

export const getStudyMaterialById = (id: string): StudyMaterial | undefined =>
  STUDY_MATERIAL_BY_ID.get(id);

export const STUDY_MATERIALS_BY_SUBJECT: Record<Subject, StudyMaterial[]> = {
  Biology: STUDY_MATERIALS.filter((item) => item.subject === 'Biology'),
  Chemistry: STUDY_MATERIALS.filter((item) => item.subject === 'Chemistry'),
};

const studyLinksCache: Partial<Record<Subject, QuestionStudyLinksMap>> = {};
const studyLinksPromises: Partial<Record<Subject, Promise<QuestionStudyLinksMap>>> = {};

export const loadStudyLinksForSubject = async (
  subject: Subject,
): Promise<QuestionStudyLinksMap> => {
  const cached = studyLinksCache[subject];
  if (cached) return cached;
  const inflight = studyLinksPromises[subject];
  if (inflight) return inflight;

  const promise = (
    subject === 'Biology'
      ? import('./studyLinksBio.json')
      : import('./studyLinksChem.json')
  )
    .then((mod) => {
      const data = (mod.default ?? {}) as QuestionStudyLinksMap;
      studyLinksCache[subject] = data;
      return data;
    })
    .catch((err) => {
      console.error(`[studyMaterials] Failed to load studyLinks for ${subject}:`, err);
      delete studyLinksPromises[subject];
      return {} as QuestionStudyLinksMap;
    });

  studyLinksPromises[subject] = promise;
  return promise;
};

export const getCachedStudyLinks = (
  subject: Subject,
  questionId: string,
): ReturnType<() => QuestionStudyLinksMap[string]> =>
  studyLinksCache[subject]?.[questionId] ?? [];

const studyOptionLinksCache: Partial<Record<Subject, QuestionStudyOptionLinksMap>> = {};
const studyOptionLinksPromises: Partial<Record<Subject, Promise<QuestionStudyOptionLinksMap>>> = {};

export const loadStudyOptionLinksForSubject = async (
  subject: Subject,
): Promise<QuestionStudyOptionLinksMap> => {
  const cached = studyOptionLinksCache[subject];
  if (cached) return cached;
  const inflight = studyOptionLinksPromises[subject];
  if (inflight) return inflight;

  const promise = (
    subject === 'Biology'
      ? import('./studyOptionLinksBio.json')
      : import('./studyOptionLinksChem.json')
  )
    .then((mod) => {
      const data = (mod.default ?? {}) as QuestionStudyOptionLinksMap;
      studyOptionLinksCache[subject] = data;
      return data;
    })
    .catch((err) => {
      console.error(`[studyMaterials] Failed to load studyOptionLinks for ${subject}:`, err);
      delete studyOptionLinksPromises[subject];
      return {} as QuestionStudyOptionLinksMap;
    });

  studyOptionLinksPromises[subject] = promise;
  return promise;
};

let studyGlossaryCache: StudyGlossaryPayload | null = null;
let studyGlossaryPromise: Promise<StudyGlossaryPayload | null> | null = null;

export const loadStudyGlossary = async (): Promise<StudyGlossaryPayload | null> => {
  if (studyGlossaryCache) return studyGlossaryCache;
  if (studyGlossaryPromise) return studyGlossaryPromise;

  studyGlossaryPromise = import('./studyGlossary.json')
    .then((mod) => {
      const data = (mod.default ?? null) as StudyGlossaryPayload | null;
      studyGlossaryCache = data;
      return data;
    })
    .catch((err) => {
      console.error('[studyMaterials] Failed to load studyGlossary:', err);
      studyGlossaryPromise = null;
      return null;
    });

  return studyGlossaryPromise;
};

let studySearchIndexCache: StudySearchIndexPayload | null = null;
let studySearchIndexPromise: Promise<StudySearchIndexPayload | null> | null = null;

export const loadStudySearchIndex = async (): Promise<StudySearchIndexPayload | null> => {
  if (studySearchIndexCache) return studySearchIndexCache;
  if (studySearchIndexPromise) return studySearchIndexPromise;

  studySearchIndexPromise = fetch(getStudySearchIndexUrl(), { cache: 'force-cache' })
    .then(async (res) => {
      if (!res.ok) return null;
      const ct = res.headers.get('content-type') ?? '';
      if (!ct.includes('json')) return null;
      const data = (await res.json()) as StudySearchIndexPayload;
      if (!data || !Array.isArray(data.materials) || !data.tokens) return null;
      studySearchIndexCache = data;
      return data;
    })
    .catch(() => {
      studySearchIndexPromise = null;
      return null;
    });

  return studySearchIndexPromise;
};

const MAX_CACHED_BBOX_DOCS = 6;
const studyBboxCache = new Map<string, StudyBboxDocument>();
const studyBboxPromises = new Map<string, Promise<StudyBboxDocument | null>>();

const touchBboxCacheEntry = (materialId: string, doc: StudyBboxDocument): void => {
  studyBboxCache.delete(materialId);
  studyBboxCache.set(materialId, doc);
  while (studyBboxCache.size > MAX_CACHED_BBOX_DOCS) {
    const oldestKey = studyBboxCache.keys().next().value;
    if (oldestKey === undefined) break;
    studyBboxCache.delete(oldestKey);
    studyBboxPromises.delete(oldestKey);
  }
};

export const loadStudyBboxDoc = async (
  materialId: string,
): Promise<StudyBboxDocument | null> => {
  const cached = studyBboxCache.get(materialId);
  if (cached) {
    touchBboxCacheEntry(materialId, cached);
    return cached;
  }
  const inflight = studyBboxPromises.get(materialId);
  if (inflight) return inflight;

  const promise = fetch(getStudyBboxDocUrl(materialId), { cache: 'force-cache' })
    .then(async (res) => {
      if (!res.ok) return null;
      const ct = res.headers.get('content-type') ?? '';
      if (!ct.includes('json')) return null;
      const data = (await res.json()) as StudyBboxDocument;
      if (!data || !Array.isArray(data.pages)) return null;
      touchBboxCacheEntry(materialId, data);
      return data;
    })
    .catch(() => {
      studyBboxPromises.delete(materialId);
      return null;
    });

  studyBboxPromises.set(materialId, promise);
  return promise;
};
