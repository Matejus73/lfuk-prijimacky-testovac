import type { SchoolId } from '../../types.ts';

export const CONTACT_EMAIL = 'ahoj@prejdisitom.sk';
export const INSTAGRAM_HANDLE = '@prejdisitom';
export const INSTAGRAM_URL = 'https://www.instagram.com/prejdisitom/';

export interface CompareFeatureRow {
  label: string;
  sito: string | boolean;
  courses: string | boolean;
  honestCatch?: boolean;
}

export const COMPARE_FEATURES: CompareFeatureRow[] = [
  {
    label: 'Skúška zadarmo bez karty',
    sito: true,
    courses: 'Nevieš do čoho ideš',
  },
  {
    label: 'Všetky lekárske fakulty v jednom účte',
    sito: true,
    courses: 'Často len 1 vybraná fakulta',
  },
  {
    label: 'SCIO príprava pre medikov v cene',
    sito: true,
    courses: 'Príplatok (+25 až 199 €)',
  },
  {
    label: 'Testovač na otázky + cvičné testy',
    sito: true,
    courses: 'Zastaralý dizajn',
  },
  {
    label: 'Nová Study Notes app + materiály',
    sito: true,
    courses: 'Rozhádzané PDF a dlhé videá (niekomu môže vyhovovať)',
  },
  {
    label: 'Žiadne predplatné',
    sito: true,
    courses: 'Často mesačné alebo ročné viazanie',
  },
  {
    label: 'Živý lektor, ktorý ťa vodí za ruku',
    sito: 'Nie — učíš sa vlastným tempom',
    courses: 'Áno — preto platíš stovky eur',
    honestCatch: true,
  },
];

export interface FacultyDetail {
  id: Extract<SchoolId, 'lfuk' | 'jlfuk' | 'upjs'>;
  city: string;
  faculty: string;
  name: string;
  examFormat: string;
  scioRequirement?: string;
  status: 'live' | 'season';
}

export const FACULTY_DETAILS: FacultyDetail[] = [
  {
    id: 'lfuk',
    city: 'Bratislava',
    faculty: 'LFUK',
    name: 'LFUK Bratislava',
    examFormat: '2 predmety (1 000 Bio + 1 000 Chem) · 2 000 otázok · študijné materiály',
    scioRequirement: '+ VŠP',
    status: 'live',
  },
  {
    id: 'jlfuk',
    city: 'Martin',
    faculty: 'JLF UK',
    name: 'JLF UK Martin',
    examFormat: '3 časti (40 Bio + 30 Chem + 66 VŠP v teste) · študijné materiály',
    scioRequirement: 'Prírodné vedy + VŠP',
    status: 'season',
  },
  {
    id: 'upjs',
    city: 'Košice',
    faculty: 'UPJŠ LF',
    name: 'UPJŠ LF Košice',
    examFormat: '2 predmety (1 500 Bio + 1 500 Chem) · 3 000 otázok · študijné materiály',
    status: 'season',
  },
];
