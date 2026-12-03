import type { QuestionFlag, QuestionFlagColor } from '../types.ts';

export interface FlagColorOption {
  value: QuestionFlagColor;
  label: string;
}

export const FLAG_COLOR_OPTIONS: FlagColorOption[] = [
  { value: 'red', label: 'Red' },
  { value: 'amber', label: 'Amber' },
  { value: 'green', label: 'Green' },
  { value: 'cyan', label: 'Cyan' },
  { value: 'purple', label: 'Purple' },
];

export const EXTRA_FLAG_COLOR_OPTIONS: FlagColorOption[] = [
  { value: 'orange', label: 'Orange' },
  { value: 'yellow', label: 'Yellow' },
  { value: 'lime', label: 'Lime' },
  { value: 'teal', label: 'Teal' },
  { value: 'blue', label: 'Blue' },
  { value: 'indigo', label: 'Indigo' },
  { value: 'magenta', label: 'Magenta' },
  { value: 'pink', label: 'Pink' },
];

export const ALL_FLAG_COLOR_OPTIONS: FlagColorOption[] = [
  ...FLAG_COLOR_OPTIONS,
  ...EXTRA_FLAG_COLOR_OPTIONS,
];

const EXTRA_FLAG_COLOR_SET = new Set<string>(
  EXTRA_FLAG_COLOR_OPTIONS.map((option) => option.value),
);

const ALL_FLAG_COLOR_SET = new Set<string>(
  ALL_FLAG_COLOR_OPTIONS.map((option) => option.value),
);

const FLAG_COLOR_LABEL_MAP: Record<QuestionFlagColor, string> = Object.fromEntries(
  ALL_FLAG_COLOR_OPTIONS.map((option) => [option.value, option.label]),
) as Record<QuestionFlagColor, string>;

export const isExtraFlagColor = (value: unknown): value is QuestionFlagColor =>
  typeof value === 'string' && EXTRA_FLAG_COLOR_SET.has(value);

export const isValidQuestionFlag = (value: unknown): value is QuestionFlag =>
  value === 'gray' || (typeof value === 'string' && ALL_FLAG_COLOR_SET.has(value));

export const FLAG_SORT_ORDER: Record<QuestionFlag, number> = {
  red: 0,
  orange: 1,
  amber: 2,
  yellow: 3,
  lime: 4,
  green: 5,
  teal: 6,
  cyan: 7,
  blue: 8,
  indigo: 9,
  purple: 10,
  magenta: 11,
  pink: 12,
  gray: 13,
};

export const getFlagColorLabel = (color: QuestionFlagColor): string =>
  FLAG_COLOR_LABEL_MAP[color];
