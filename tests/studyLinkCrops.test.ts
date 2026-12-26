import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { getStudyMaterialById } from '../src/data/studyMaterials.ts';
import type { QuestionStudyLinksMap } from '../src/types.ts';

interface StudyLinkCropBox {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface StudyLinkCropEntry {
  linkIndex: number;
  materialId: string;
  boxes: StudyLinkCropBox[];
  matchQuality: 'exact' | 'fuzzy' | 'page-fallback';
}

type QuestionStudyLinkCropsMap = Record<string, StudyLinkCropEntry[]>;

const EPS = 1e-4;

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), 'utf8')) as T;
}

describe('studyLinkCrops mappings', () => {
  const cases = [
    {
      subject: 'Biology',
      linksPath: '../src/data/studyLinksBio.json',
      cropsPath: '../src/data/studyLinkCropsBio.json',
    },
    {
      subject: 'Chemistry',
      linksPath: '../src/data/studyLinksChem.json',
      cropsPath: '../src/data/studyLinkCropsChem.json',
    },
  ];

  for (const { subject, linksPath, cropsPath } of cases) {
    it(`covers every ${subject} link with valid normalized crop boxes`, (t) => {
      const url = new URL(cropsPath, import.meta.url);
      if (!existsSync(url)) {
        t.skip(`${cropsPath} not generated yet`);
        return;
      }

      const linksMap = readJson<QuestionStudyLinksMap>(linksPath);
      const cropsMap = readJson<QuestionStudyLinkCropsMap>(cropsPath);

      assert.equal(Object.keys(cropsMap).length, Object.keys(linksMap).length);

      for (const [qid, links] of Object.entries(linksMap)) {
        const crops = cropsMap[qid];
        assert.ok(Array.isArray(crops), `Missing crops array for ${qid}`);
        assert.equal(crops.length, links.length, `Crop count mismatch for ${qid}`);

        for (let i = 0; i < links.length; i += 1) {
          const link = links[i];
          const crop = crops[i];
          assert.equal(crop.linkIndex, i, `Bad linkIndex for ${qid}[${i}]`);
          assert.equal(crop.materialId, link.materialId, `Material mismatch for ${qid}[${i}]`);
          assert.ok(
            crop.matchQuality === 'exact' ||
              crop.matchQuality === 'fuzzy' ||
              crop.matchQuality === 'page-fallback',
            `Invalid matchQuality for ${qid}[${i}]`,
          );

          const mat = getStudyMaterialById(link.materialId);
          assert.ok(mat, `Unknown material ${link.materialId}`);
          assert.ok(crop.boxes.length >= 1, `Empty boxes for ${qid}[${i}]`);

          for (const box of crop.boxes) {
            assert.ok(
              Number.isInteger(box.page) &&
                box.page >= link.pdfPageStart &&
                box.page <= link.pdfPageEnd &&
                box.page <= mat.pages,
              `Page ${box.page} out of range for ${qid}[${i}]`,
            );
            assert.ok(box.x >= -EPS && box.x <= 1 + EPS, `x out of bounds for ${qid}[${i}]`);
            assert.ok(box.y >= -EPS && box.y <= 1 + EPS, `y out of bounds for ${qid}[${i}]`);
            assert.ok(box.w > 0 && box.h > 0, `Non-positive crop size for ${qid}[${i}]`);
            assert.ok(box.x + box.w <= 1 + EPS, `x+w > 1 for ${qid}[${i}]`);
            assert.ok(box.y + box.h <= 1 + EPS, `y+h > 1 for ${qid}[${i}]`);

            if (mat.isSpread && link.spreadSide === 'left') {
              assert.ok(box.x + box.w <= 0.515 + EPS, `Left spread box crosses gutter for ${qid}[${i}]`);
            } else if (mat.isSpread && link.spreadSide === 'right') {
              assert.ok(box.x >= 0.485 - EPS, `Right spread box crosses gutter for ${qid}[${i}]`);
            }
          }
        }
      }
    });
  }
});
