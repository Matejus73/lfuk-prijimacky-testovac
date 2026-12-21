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
  amber: 1,
  yellow: 2,
  lime: 3,
  green: 4,
  teal: 5,
  cyan: 6,
  blue: 7,
  indigo: 8,
  purple: 9,
  magenta: 10,
  pink: 11,
  gray: 12,
};

export const getFlagColorLabel = (color: QuestionFlagColor): string =>
  FLAG_COLOR_LABEL_MAP[color];
