export interface Option {
  label: string;
  text: string;
  is_correct: boolean;
}

export interface Question {
  id: string;
  subject: string;
  question: string;
  options: Option[];
}

export type Subject = 'Biology' | 'Chemistry';

export type AppPage = 'home' | 'schools' | 'workspace' | 'library';

export type SchoolId = 'lfuk' | 'jlfuk' | 'upjs' | 'lfmu' | 'lf1uk' | 'lfup';

export interface SchoolDefinition {
  id: SchoolId;
  shortName: string;
  name: string;
  fullName: string;
  city: string;
  country: 'SK' | 'CZ';
  status: 'available' | 'coming-soon';
  subjects: string[];
  description: string;
  examSummary: string;
}

export type AnswerResult = 'correct' | 'incorrect' | 'unanswered';
export type KnowledgeState = 'knows' | 'almost' | 'doesnt-know' | 'unanswered';
export type ForcedKnowledgeState = Exclude<KnowledgeState, 'unanswered'>;
export type QuestionFlagColor =
  | 'red'
  | 'amber'
  | 'green'
  | 'cyan'
  | 'purple'
  | 'lime'
  | 'teal'
  | 'blue'
  | 'indigo'
  | 'magenta'
  | 'pink';
export type QuestionFlag = 'gray' | QuestionFlagColor;

export interface QuestionStats {
  correct: number;
  incorrect: number;
  attempts: number;
  streak: number;
  mastery: number;
  lastAnswer: string[];
  lastResult?: AnswerResult;
  forcedState?: ForcedKnowledgeState;
  flag?: QuestionFlag;
  lapses?: number;
  revisedCount?: number;
}

export type StatsByQuestion = Record<string, QuestionStats>;
export type AllStats = Record<Subject, StatsByQuestion>;

export type HistorySort =
  | 'ascending'
  | 'descending'
  | 'least-known'
  | 'most-known';

export interface PracticeFlagFilter {
  anyFlagged: boolean;
  flagColors: QuestionFlagColor[];
}

export type AppMode = 'practice' | 'revision' | 'test';
export type TestPhase = 'setup' | 'running' | 'review';
export type EditableQuestion = Question & { options: Question['options'] };
export type CopyStatus = 'idle' | 'copied' | 'failed';

export interface StoredPracticePosition {
  subject: Subject;
  questionId: string;
  bySubject?: Partial<Record<Subject, string>>;
}

export interface OptionEditDiff {
  isCorrectEdited: boolean;
  isTextEdited: boolean;
  isEdited: boolean;
}

export interface QuestionEditDiff {
  isEdited: boolean;
  isQuestionTextEdited: boolean;
  editedOptions: Record<string, OptionEditDiff>;
}

export interface SubjectTestConfig {
  count: number;
  rangeStart: number;
  rangeEnd: number;
}

export interface TestQuestionFilter {
  known: boolean;
  unknown: boolean;
  unanswered: boolean;
  keepsForgetting: boolean;
  flagColors: QuestionFlagColor[];
}

export interface TestConfig {
  Biology: SubjectTestConfig;
  Chemistry: SubjectTestConfig;
  timerEnabled: boolean;
  durationMinutes: number;
  questionFilter: TestQuestionFilter;
}

export interface TestPreset {
  id: string;
  label: string;
  config: TestConfig;
}

export interface TestQuestionItem {
  key: string;
  subject: Subject;
  questionId: string;
  bankNumber: number;
  optionLabels: string[];
}

export interface TestSession {
  id: string;
  config: TestConfig;
  items: TestQuestionItem[];
  startedAt: number;
  durationSeconds: number | null;
  answers: Record<string, string[]>;
  confirmedNoneKeys: string[];
  visitedKeys: string[];
  flaggedKeys: string[];
  currentIndex: number;
}

export interface TestQuestionGrade {
  key: string;
  subject: Subject;
  questionId: string;
  bankNumber: number;
  optionLabels: string[];
  selectedLabels: string[];
  correctLabels: string[];
  points: number;
  maxPoints: number;
  matchedOptions: number;
  isPerfect: boolean;
  wasVisited: boolean;
  wasAnswered: boolean;
  wasFlagged?: boolean;
}

export interface SubjectTestBreakdown {
  subject: Subject;
  points: number;
  maxPoints: number;
  percentage: number;
  perfectCount: number;
  mistakeCount: number;
  totalQuestions: number;
  visitedCount: number;
}

export interface TestResultRecord {
  id: string;
  completedAt: string;
  config: TestConfig;
  elapsedSeconds: number;
  timedOut: boolean;
  totalPoints: number;
  maxPoints: number;
  percentage: number;
  perfectCount: number;
  mistakeCount: number;
  totalQuestions: number;
  visitedCount: number;
  recordedToStatsCount: number;
  scoreDistribution: Record<string, number>;
  bySubject: Record<Subject, SubjectTestBreakdown | null>;
  grades: TestQuestionGrade[];
}

export interface TestHistorySummary {
  testCount: number;
  averagePercentage: number;
  bestPercentage: number;
  realExamCount: number;
  bestRealExamPercentage: number | null;
  latestPercentage: number | null;
  bySubjectAverage: Record<Subject, number | null>;
}

export type StudyMaterialCategory =
  | 'textbook'
  | 'supplement'
  | 'textbook-legacy'
  | 'notes'
  | 'map'
  | 'exercises'
  | 'questions';

export interface StudyMaterialTocEntry {
  section: string;
  title: string;
  pdfPageStart: number;
  pdfPageEnd?: number;
  printedPageStart?: number;
  printedPageEnd?: number;
}

export interface StudyMaterial {
  id: string;
  subject: Subject;
  category: StudyMaterialCategory;
  title: string;
  shortTitle: string;
  groupLabel: string;
  relativePath: string;
  driveId: string;
  pages: number;
  sizeBytes: number;
  isSpread: boolean;
  pdfPageOffset: number | null;
  toc: StudyMaterialTocEntry[];
}

export interface StudyMaterialLink {
  materialId: string;
  pdfPageStart: number;
  pdfPageEnd: number;
  printedPageStart?: number;
  printedPageEnd?: number;
  spreadSide?: 'left' | 'right' | 'both';
  section: string;
  startAnchor: string;
  endAnchor: string;
  note?: string;
  role: 'primary' | 'supplementary';
}

export type QuestionStudyLinksMap = Record<string, StudyMaterialLink[]>;

export interface StudyCropBox {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StudyLinkCropEntry {
  linkIndex: number;
  materialId: string;
  boxes: StudyCropBox[];
  matchQuality: 'exact' | 'fuzzy' | 'page-fallback';
}

export type QuestionStudyLinkCropsMap = Record<string, StudyLinkCropEntry[]>;

export interface StudyOptionLink {
  materialId: string;
  pdfPageStart: number;
  pdfPageEnd: number;
  printedPageStart?: number;
  spreadSide?: 'left' | 'right' | 'both';
  section?: string;
  startAnchor?: string;
  endAnchor?: string;
  boxes: StudyCropBox[];
  matchType: 'exact' | 'related' | 'question-fallback';
}

export interface StudyOptionEntry {
  isCorrect: boolean;
  explanation: string;
  links: StudyOptionLink[];
}

export type QuestionStudyOptionLinksMap = Record<string, Record<string, StudyOptionEntry>>;

export interface StudyGlossaryEntry {
  term: string;
  subject: 'Biology' | 'Chemistry' | 'Both';
  aliases: string[];
  definition: string;
  materialId?: string;
  pdfPage?: number;
  printedPage?: number;
  spreadSide?: 'left' | 'right' | 'both';
  section?: string;
  box?: StudyCropBox;
  wordBox?: StudyCropBox;
}

export interface StudyGlossaryPayload {
  version: number;
  count: number;
  entries: Record<string, StudyGlossaryEntry>;
  aliasIndex: Record<string, string>;
}

export interface StudyBboxWord {
  x: number;
  y: number;
  w: number;
  h: number;
  t: string;
}

export interface StudyBboxBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  words: StudyBboxWord[];
}

export interface StudyBboxPage {
  page: number;
  width: number;
  height: number;
  source: string;
  blocks: StudyBboxBlock[];
}

export interface StudyBboxDocument {
  materialId: string;
  relativePath: string;
  source: string;
  isSpread: boolean;
  pageCount: number;
  pages: StudyBboxPage[];
}

export interface StudySearchIndexPayload {
  version: number;
  materials: string[];
  tokenCount: number;
  tokens: Record<string, number[][]>;
}

export type RightPanelTab = 'history' | 'books';

export type AskHoverPreviewDetail =
  | { kind: 'option'; subject: Subject; questionId: string; label: string }
  | { kind: 'word'; subject: Subject; questionId: string; query: string }
  | null;

export type AskSelection =
  | {
      kind: 'options';
      subject: Subject;
      questionId: string;
      optionLabels: string[];
      optionTexts: Record<string, string>;
    }
  | {
      kind: 'word';
      subject: Subject;
      questionId: string;
      query: string;
    }
  | {
      kind: 'multi';
      subject: Subject;
      questionId: string;
      optionLabels: string[];
      optionTexts: Record<string, string>;
      words: string[];
    };
