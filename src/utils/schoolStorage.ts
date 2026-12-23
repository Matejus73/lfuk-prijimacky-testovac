import { SELECTED_SCHOOL_STORAGE_KEY } from '../constants/storage.ts';
import { DEFAULT_SCHOOL_ID, getSchoolById } from '../data/schools.ts';
import type { SchoolId } from '../types.ts';

export const loadStoredSelectedSchoolId = (): SchoolId => {
  try {
    const saved = localStorage.getItem(SELECTED_SCHOOL_STORAGE_KEY);
    return getSchoolById(saved).id;
  } catch {
    return DEFAULT_SCHOOL_ID;
  }
};

export const saveStoredSelectedSchoolId = (schoolId: SchoolId): void => {
  try {
    localStorage.setItem(SELECTED_SCHOOL_STORAGE_KEY, getSchoolById(schoolId).id);
  } catch {
    // Storage can be unavailable in restricted contexts.
  }
};
