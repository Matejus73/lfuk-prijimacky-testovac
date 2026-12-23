import studyCatalogJson from './studyCatalog.json' with { type: 'json' };
import type { QuestionStudyLinksMap, StudyMaterial, Subject } from '../types.ts';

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
      ? import('./studyLinksBio.json', { with: { type: 'json' } })
      : import('./studyLinksChem.json', { with: { type: 'json' } })
  )
    .then((mod) => {
      const data = (mod.default ?? {}) as QuestionStudyLinksMap;
      studyLinksCache[subject] = data;
      return data;
    })
    .catch(() => {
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
