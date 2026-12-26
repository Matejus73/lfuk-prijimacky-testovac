import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { getStudyMaterialById } from '../src/data/studyMaterials.ts';

interface GlossaryBox {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface GlossaryEntry {
  term: string;
  subject: 'Biology' | 'Chemistry' | 'Both';
  aliases: string[];
  definition: string;
  materialId?: string;
  pdfPage?: number;
  printedPage?: number;
  spreadSide?: 'left' | 'right' | 'both';
  section?: string;
  box?: GlossaryBox;
  wordBox?: GlossaryBox;
}

interface StudyGlossaryPayload {
  version: number;
  count: number;
  entries: Record<string, GlossaryEntry>;
  aliasIndex: Record<string, string>;
}

const EPS = 1e-4;

function checkBox(box: GlossaryBox, maxPage: number, ctx: string) {
  assert.ok(box.page >= 1 && box.page <= maxPage, `${ctx}: bad page ${box.page}`);
  assert.ok(box.x >= -EPS && box.x <= 1 + EPS, `${ctx}: x out of range`);
  assert.ok(box.y >= -EPS && box.y <= 1 + EPS, `${ctx}: y out of range`);
  assert.ok(box.w > 0 && box.h > 0, `${ctx}: non-positive size`);
  assert.ok(box.x + box.w <= 1 + EPS, `${ctx}: x+w > 1`);
  assert.ok(box.y + box.h <= 1 + EPS, `${ctx}: y+h > 1`);
}

describe('studyGlossary dataset', () => {
  it('has valid Slovak definitions, aliasIndex integrity, and textbook highlight boxes', (t) => {
    const url = new URL('../src/data/studyGlossary.json', import.meta.url);
    if (!existsSync(url)) {
      t.skip('studyGlossary.json not generated yet');
      return;
    }

    const payload = JSON.parse(readFileSync(url, 'utf8')) as StudyGlossaryPayload;
    const keys = Object.keys(payload.entries);
    assert.equal(payload.count, keys.length);
    assert.ok(keys.length >= 200, `Expected at least 200 glossary terms, got ${keys.length}`);

    for (const key of keys) {
      const entry = payload.entries[key];
      assert.ok(entry.term.trim().length > 0, `Empty term for ${key}`);
      assert.ok(
        entry.subject === 'Biology' || entry.subject === 'Chemistry' || entry.subject === 'Both',
        `Invalid subject for ${key}`,
      );
      assert.ok(entry.definition.trim().length >= 12, `Short definition for ${key}`);
      assert.ok(Array.isArray(entry.aliases) && entry.aliases.length >= 1, `Missing aliases for ${key}`);

      if (entry.materialId) {
        const mat = getStudyMaterialById(entry.materialId);
        assert.ok(mat, `Unknown material ${entry.materialId} for ${key}`);
        assert.ok(
          typeof entry.pdfPage === 'number' && entry.pdfPage >= 1 && entry.pdfPage <= mat.pages,
          `Out-of-range pdfPage for ${key}`,
        );
        if (mat.isSpread) {
          assert.ok(
            entry.spreadSide === 'left' ||
              entry.spreadSide === 'right' ||
              entry.spreadSide === 'both',
            `Missing spreadSide for spread material ${entry.materialId} (${key})`,
          );
        }
        if (entry.box) checkBox(entry.box, mat.pages, `${key}.box`);
        if (entry.wordBox) checkBox(entry.wordBox, mat.pages, `${key}.wordBox`);
      }
    }

    for (const [alias, targetKey] of Object.entries(payload.aliasIndex)) {
      assert.ok(alias.length > 0, 'Empty alias key');
      assert.ok(targetKey in payload.entries, `Alias "${alias}" points to missing key "${targetKey}"`);
    }
  });
});
