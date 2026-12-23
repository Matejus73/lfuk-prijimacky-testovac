import { ALL_FLAG_COLOR_OPTIONS } from '../constants/flags.ts';
import {
  FAKE_STATS_BACKUP_STORAGE_KEY,
  FAKE_TEST_HISTORY_BACKUP_STORAGE_KEY,
} from '../constants/storage.ts';
import type {
  AllStats,
  Question,
  QuestionFlagColor,
  QuestionStats,
  Subject,
  TestConfig,
  TestResultRecord,
} from '../types.ts';
import { createTestSession, getTestItemDisplayedOptions, gradeTestSession } from './testUtils.ts';

export * from './debugSettingsCore.ts';

export interface FakeStatsBackup {
  stats: AllStats;
  testHistory: TestResultRecord[];
}

export function loadStoredFakeStatsBackup(): FakeStatsBackup | null {
  if (typeof window === 'undefined') return null;
  try {
    const rawStats = window.localStorage.getItem(FAKE_STATS_BACKUP_STORAGE_KEY);
    const rawHistory = window.localStorage.getItem(FAKE_TEST_HISTORY_BACKUP_STORAGE_KEY);
    if (!rawStats && !rawHistory) return null;
    const parsedStats = rawStats
      ? (JSON.parse(rawStats) as AllStats)
      : { Biology: {}, Chemistry: {} };
    const parsedHistory = rawHistory ? (JSON.parse(rawHistory) as TestResultRecord[]) : [];
    return {
      stats: {
        Biology: parsedStats?.Biology ?? {},
        Chemistry: parsedStats?.Chemistry ?? {},
      },
      testHistory: Array.isArray(parsedHistory) ? parsedHistory : [],
    };
  } catch {
    return null;
  }
}

export function saveStoredFakeStatsBackup(backup: FakeStatsBackup): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FAKE_STATS_BACKUP_STORAGE_KEY, JSON.stringify(backup.stats));
    window.localStorage.setItem(
      FAKE_TEST_HISTORY_BACKUP_STORAGE_KEY,
      JSON.stringify(backup.testHistory),
    );
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredFakeStatsBackup(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(FAKE_STATS_BACKUP_STORAGE_KEY);
    window.localStorage.removeItem(FAKE_TEST_HISTORY_BACKUP_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FLAG_PALETTE_FOR_FAKE: QuestionFlagColor[] = ALL_FLAG_COLOR_OPTIONS.slice(0, 8).map(
  (option) => option.value,
);

export function buildFakeStats(
  datasets: Record<Subject, Question[]>,
  seed = 1337,
): AllStats {
  const rand = mulberry32(seed);
  const result: AllStats = {
    Biology: {},
    Chemistry: {},
  };

  for (const subject of ['Biology', 'Chemistry'] as const) {
    const list = datasets[subject];
    for (let i = 0; i < list.length; i += 1) {
      const question = list[i];
      const roll = rand();
      // Leave ~40% unanswered so coverage & unanswered filters stay meaningful
      if (roll > 0.6) {
        if (rand() < 0.04) {
          const flag = FLAG_PALETTE_FOR_FAKE[Math.floor(rand() * FLAG_PALETTE_FOR_FAKE.length)];
          result[subject][question.id] = {
            correct: 0,
            incorrect: 0,
            attempts: 0,
            streak: 0,
            mastery: 0,
            lastAnswer: [],
            flag,
          };
        }
        continue;
      }

      const correctLabels = question.options
        .filter((option) => option.is_correct)
        .map((option) => option.label);
      const incorrectLabels = question.options
        .filter((option) => !option.is_correct)
        .map((option) => option.label);

      const bucket = rand();
      let entry: QuestionStats;

      if (bucket < 0.56) {
        const attempts = 2 + Math.floor(rand() * 4);
        const hadSlip = rand() < 0.25;
        const incorrect = hadSlip ? 1 : 0;
        const correct = attempts - incorrect;
        const mastery = Math.round((0.82 + rand() * 0.17) * 1000) / 1000;
        entry = {
          correct,
          incorrect,
          attempts,
          streak: Math.max(1, correct - incorrect),
          mastery,
          lastAnswer: correctLabels,
          lastResult: 'correct',
          revisedCount: hadSlip && rand() < 0.7 ? 1 + Math.floor(rand() * 2) : 0,
        };
      } else if (bucket < 0.8) {
        const attempts = 2 + Math.floor(rand() * 3);
        const incorrect = 1 + Math.floor(rand() * 2);
        const correct = Math.max(1, attempts - incorrect);
        const lastWasCorrect = rand() < 0.55;
        const mastery = Math.round((0.44 + rand() * 0.33) * 1000) / 1000;
        const fallbackWrong = incorrectLabels.length > 0 ? [incorrectLabels[0]] : [];
        entry = {
          correct,
          incorrect,
          attempts: correct + incorrect,
          streak: lastWasCorrect ? 1 : -1,
          mastery,
          lastAnswer: lastWasCorrect ? correctLabels : fallbackWrong,
          lastResult: lastWasCorrect ? 'correct' : 'incorrect',
          lapses: !lastWasCorrect && rand() < 0.45 ? 1 : 0,
          revisedCount: rand() < 0.4 ? 1 : 0,
        };
      } else {
        const incorrect = 1 + Math.floor(rand() * 3);
        const correct = rand() < 0.35 ? 1 : 0;
        const mastery = Math.round((0.12 + rand() * 0.25) * 1000) / 1000;
        const fallbackWrong = incorrectLabels.length > 0 ? [incorrectLabels[0]] : [];
        entry = {
          correct,
          incorrect,
          attempts: correct + incorrect,
          streak: -incorrect,
          mastery,
          lastAnswer: fallbackWrong,
          lastResult: 'incorrect',
          lapses: incorrect >= 2 || correct > 0 ? 1 + Math.floor(rand() * 2) : 0,
          revisedCount: rand() < 0.25 ? 1 : 0,
        };
      }

      if (rand() < 0.14) {
        entry.flag = FLAG_PALETTE_FOR_FAKE[Math.floor(rand() * FLAG_PALETTE_FOR_FAKE.length)];
      }

      result[subject][question.id] = entry;
    }
  }

  return result;
}

export function buildFakeTestHistory(
  datasets: Record<Subject, Question[]>,
  fakeStats: AllStats,
  seed = 4242,
): TestResultRecord[] {
  const rand = mulberry32(seed);
  const questionMaps: Record<Subject, Map<string, Question>> = {
    Biology: new Map(datasets.Biology.map((question) => [question.id, question] as const)),
    Chemistry: new Map(datasets.Chemistry.map((question) => [question.id, question] as const)),
  };

  const runs: Array<{
    id: string;
    daysAgo: number;
    bioCount: number;
    chemCount: number;
    durationMinutes: number;
    elapsedSeconds: number;
    targetAccuracy: number;
  }> = [
    {
      id: 'fake-test-4',
      daysAgo: 1,
      bioCount: Math.min(100, datasets.Biology.length),
      chemCount: Math.min(100, datasets.Chemistry.length),
      durationMinutes: 150,
      elapsedSeconds: 5940,
      targetAccuracy: 0.84,
    },
    {
      id: 'fake-test-3',
      daysAgo: 4,
      bioCount: Math.min(20, datasets.Biology.length),
      chemCount: Math.min(20, datasets.Chemistry.length),
      durationMinutes: 30,
      elapsedSeconds: 1410,
      targetAccuracy: 0.78,
    },
    {
      id: 'fake-test-2',
      daysAgo: 8,
      bioCount: Math.min(100, datasets.Biology.length),
      chemCount: Math.min(100, datasets.Chemistry.length),
      durationMinutes: 150,
      elapsedSeconds: 6820,
      targetAccuracy: 0.71,
    },
    {
      id: 'fake-test-1',
      daysAgo: 14,
      bioCount: Math.min(20, datasets.Biology.length),
      chemCount: Math.min(20, datasets.Chemistry.length),
      durationMinutes: 30,
      elapsedSeconds: 1680,
      targetAccuracy: 0.62,
    },
  ];

  const now = Date.now();
  const records: TestResultRecord[] = [];

  for (const run of runs) {
    const config: TestConfig = {
      Biology: {
        count: run.bioCount,
        rangeStart: 1,
        rangeEnd: Math.max(1, datasets.Biology.length),
      },
      Chemistry: {
        count: run.chemCount,
        rangeStart: 1,
        rangeEnd: Math.max(1, datasets.Chemistry.length),
      },
      timerEnabled: true,
      durationMinutes: run.durationMinutes,
      questionFilter: {
        known: true,
        unknown: true,
        unanswered: true,
        keepsForgetting: true,
        flagColors: [],
      },
    };

    const session = createTestSession(config, datasets, fakeStats);
    session.id = run.id;

    for (const item of session.items) {
      session.visitedKeys.push(item.key);
      const question = questionMaps[item.subject].get(item.questionId);
      if (!question) continue;
      const displayed = getTestItemDisplayedOptions(question, item.optionLabels);
      const correctLabels = displayed
        .filter((option) => option.is_correct)
        .map((option) => option.label);

      if (rand() < run.targetAccuracy) {
        if (correctLabels.length > 0) {
          session.answers[item.key] = correctLabels;
        } else {
          session.confirmedNoneKeys.push(item.key);
        }
      } else {
        const wrong = displayed.find((option) => !option.is_correct);
        session.answers[item.key] = wrong ? [wrong.label] : [];
        if (!wrong) {
          session.confirmedNoneKeys.push(item.key);
        }
      }
    }

    const completedAt = new Date(now - run.daysAgo * 86_400_000).toISOString();
    records.push(
      gradeTestSession(session, datasets, {
        elapsedSeconds: run.elapsedSeconds,
        timedOut: false,
        completedAt,
      }),
    );
  }

  return records;
}
