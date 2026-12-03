import type { SchoolDefinition, SchoolId } from '../types.ts';

export const DEFAULT_SCHOOL_ID: SchoolId = 'lfuk';

export const SCHOOLS: SchoolDefinition[] = [
  {
    id: 'lfuk',
    shortName: 'LFUK',
    name: 'LFUK Bratislava',
    fullName: 'Lekárska fakulta Univerzity Komenského v Bratislave',
    city: 'Bratislava',
    country: 'SK',
    status: 'available',
    subjects: ['Biology', 'Chemistry'],
    description:
      'Complete official Biology & Chemistry entrance exam banks with 8-option practice, spaced revision, and real 4-option exam simulation.',
    examSummary: '100 Bio + 100 Chem · 180 min · 42% + 42% weight',
  },
  {
    id: 'jlfuk',
    shortName: 'JLF UK',
    name: 'JLF UK Martin',
    fullName: 'Jesseniova lekárska fakulta UK v Martine',
    city: 'Martin',
    country: 'SK',
    status: 'coming-soon',
    subjects: ['Biology', 'Chemistry'],
    description:
      'Entrance test bank and weighted scoring profile for Jessenius Faculty of Medicine in Martin.',
    examSummary: 'Biology & Chemistry · Coming soon',
  },
  {
    id: 'upjs',
    shortName: 'UPJŠ LF',
    name: 'UPJŠ LF Košice',
    fullName: 'Lekárska fakulta UPJŠ v Košiciach',
    city: 'Košice',
    country: 'SK',
    status: 'coming-soon',
    subjects: ['Biology', 'Chemistry'],
    description:
      'Entrance exam question bank and timed mock tests tailored for UPJŠ Faculty of Medicine.',
    examSummary: 'Biology & Chemistry · Coming soon',
  },
  {
    id: 'lfmu',
    shortName: 'LF MU',
    name: 'LF MU Brno',
    fullName: 'Lékařská fakulta Masarykovy univerzity',
    city: 'Brno',
    country: 'CZ',
    status: 'coming-soon',
    subjects: ['Biology', 'Chemistry', 'Physics'],
    description:
      'Preparation sets for Masaryk University medical entrance tests covering Biology, Chemistry, and Physics.',
    examSummary: 'Bio, Chem & Physics · Coming soon',
  },
  {
    id: 'lf1uk',
    shortName: '1. LF UK',
    name: '1. LF UK Praha',
    fullName: '1. lékařská fakulta Univerzity Karlovy',
    city: 'Praha',
    country: 'CZ',
    status: 'coming-soon',
    subjects: ['Biology', 'Chemistry', 'Physics'],
    description:
      'Practice bank and mock exam presets for the First Faculty of Medicine at Charles University.',
    examSummary: 'Bio, Chem & Physics · Coming soon',
  },
  {
    id: 'lfup',
    shortName: 'LF UP',
    name: 'LF UP Olomouc',
    fullName: 'Lékařská fakulta Univerzity Palackého',
    city: 'Olomouc',
    country: 'CZ',
    status: 'coming-soon',
    subjects: ['Biology', 'Chemistry', 'Physics'],
    description:
      'Model test sets and revision decks for Palacký University Olomouc medical entrance exams.',
    examSummary: 'Bio, Chem & Physics · Coming soon',
  },
];

export const getSchoolById = (id: string | null | undefined): SchoolDefinition => {
  const found = SCHOOLS.find((school) => school.id === id && school.status === 'available');
  if (found) return found;
  return SCHOOLS[0];
};
