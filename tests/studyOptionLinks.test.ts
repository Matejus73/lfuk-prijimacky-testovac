import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { getStudyMaterialById } from '../src/data/studyMaterials.ts';
import type { Question } from '../src/types.ts';

interface OptionCropBox {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface OptionStudyLink {
  materialId: string;
  pdfPageStart: number;
  pdfPageEnd: number;
  printedPageStart?: number;
  spreadSide?: 'left' | 'right' | 'both';
  section?: string;
  startAnchor?: string;
  endAnchor?: string;
  boxes: OptionCropBox[];
  matchType: 'exact' | 'related' | 'question-fallback';
}

interface OptionStudyEntry {
  isCorrect: boolean;
  explanation: string;
  links: OptionStudyLink[];
}

type QuestionOptionStudyLinksMap = Record<string, Record<string, OptionStudyEntry>>;

const EPS = 1e-4;

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), 'utf8')) as T;
}

describe('studyOptionLinks mappings', () => {
  const cases = [
    {
      subject: 'Biology',
      questionsPath: '../src/data/OtazkyBio.json',
      optionLinksPath: '../src/data/studyOptionLinksBio.json',
    },
    {
      subject: 'Chemistry',
      questionsPath: '../src/data/OtazkyChem.json',
      optionLinksPath: '../src/data/studyOptionLinksChem.json',
    },
  ];

  for (const { subject, questionsPath, optionLinksPath } of cases) {
    it(`covers all ${subject} questions and options a–h with valid explanations and boxes`, (t) => {
      const url = new URL(optionLinksPath, import.meta.url);
      if (!existsSync(url)) {
        t.skip(`${optionLinksPath} not generated yet`);
        return;
      }

      const questions = readJson<Question[]>(questionsPath);
      const optionMap = readJson<QuestionOptionStudyLinksMap>(optionLinksPath);

      assert.equal(
        Object.keys(optionMap).length,
        questions.length,
        `Expected ${questions.length} ${subject} questions, got ${Object.keys(optionMap).length}`,
      );

      for (const question of questions) {
        const qEntry = optionMap[question.id];
        assert.ok(qEntry && typeof qEntry === 'object', `Missing ${question.id}`);

        for (const opt of question.options) {
          const entry = qEntry[opt.label];
          assert.ok(entry, `Missing ${question.id}.${opt.label}`);
          assert.equal(
            entry.isCorrect,
            Boolean(opt.is_correct),
            `isCorrect mismatch for ${question.id}.${opt.label}`,
          );
          assert.ok(
            typeof entry.explanation === 'string' && entry.explanation.trim().length >= 10,
            `Short/missing explanation for ${question.id}.${opt.label}`,
          );
          assert.ok(
            Array.isArray(entry.links) && entry.links.length >= 1,
            `Missing links for ${question.id}.${opt.label}`,
          );

          for (const link of entry.links) {
            const mat = getStudyMaterialById(link.materialId);
            assert.ok(mat, `Unknown material ${link.materialId} for ${question.id}.${opt.label}`);
            assert.ok(
              link.pdfPageStart >= 1 &&
                link.pdfPageStart <= link.pdfPageEnd &&
                link.pdfPageEnd <= mat.pages,
              `Out-of-range pages for ${question.id}.${opt.label}`,
            );
            if (mat.isSpread) {
              assert.ok(
                link.spreadSide === 'left' ||
                  link.spreadSide === 'right' ||
                  link.spreadSide === 'both',
                `Missing spreadSide on spread material ${link.materialId} for ${question.id}.${opt.label}`,
              );
            }
            assert.ok(
              link.matchType === 'exact' ||
                link.matchType === 'related' ||
                link.matchType === 'question-fallback',
              `Invalid matchType for ${question.id}.${opt.label}`,
            );
            assert.ok(link.boxes.length >= 1, `Empty boxes for ${question.id}.${opt.label}`);

            for (const box of link.boxes) {
              assert.ok(
                box.page >= link.pdfPageStart && box.page <= link.pdfPageEnd,
                `Box page out of range for ${question.id}.${opt.label}`,
              );
              assert.ok(box.x >= -EPS && box.x <= 1 + EPS, `x out of bounds for ${question.id}.${opt.label}`);
              assert.ok(box.y >= -EPS && box.y <= 1 + EPS, `y out of bounds for ${question.id}.${opt.label}`);
              assert.ok(box.w > 0 && box.h > 0, `Non-positive size for ${question.id}.${opt.label}`);
              assert.ok(box.x + box.w <= 1 + EPS, `x+w > 1 for ${question.id}.${opt.label}`);
              assert.ok(box.y + box.h <= 1 + EPS, `y+h > 1 for ${question.id}.${opt.label}`);
            }
          }
        }
      }
    });
  }
});
