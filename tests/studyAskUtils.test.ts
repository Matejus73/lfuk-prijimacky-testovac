import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { STUDY_MATERIAL_BY_ID } from '../src/data/studyMaterials.ts';
import type {
  StudyBboxPage,
  StudyGlossaryPayload,
  StudyMaterialLink,
  StudySearchIndexPayload,
} from '../src/types.ts';
import {
  findSectionForPdfPage,
  findWordHighlightBoxesInPage,
  getBookCoverStyle,
  lookupGlossaryTerm,
  normalizeLookupText,
  resolveOptionsCutoutItems,
  resolveQuestionCutoutItems,
  searchStudyIndex,
} from '../src/utils/studyAskUtils.ts';

describe('studyAskUtils', () => {
  it('normalizes Slovak diacritics and case consistently', () => {
    assert.equal(normalizeLookupText('  Ribozómy  '), 'ribozomy');
    assert.equal(normalizeLookupText('Červené krvinky'), 'cervene krvinky');
  });

  it('looks up glossary terms by exact key, alias, and inflected prefix', () => {
    const glossary: StudyGlossaryPayload = {
      version: 1,
      count: 1,
      entries: {
        ribozom: {
          term: 'ribozóm',
          subject: 'Biology',
          aliases: ['ribozom', 'ribozomy', 'ribozomov'],
          definition: 'Organela zabezpečujúca syntézu bielkovín.',
          materialId: 'bio-1',
          pdfPage: 21,
        },
      },
      aliasIndex: {
        ribozom: 'ribozom',
        ribozomy: 'ribozom',
        ribozomov: 'ribozom',
      },
    };

    assert.equal(lookupGlossaryTerm(glossary, 'ribozóm')?.term, 'ribozóm');
    assert.equal(lookupGlossaryTerm(glossary, 'ribozómov')?.term, 'ribozóm');
    assert.equal(lookupGlossaryTerm(glossary, 'ribozómami')?.term, 'ribozóm');
    assert.equal(lookupGlossaryTerm(glossary, 'nezmyselxyz'), null);
  });

  it('ranks current question linked pages ahead of other textbooks in search', () => {
    const searchIndex: StudySearchIndexPayload = {
      version: 1,
      materials: ['bio-1', 'bio-5', 'bio-rp-01-45c938'],
      tokenCount: 1,
      tokens: {
        mitochondria: [
          [0, 21, 34],
          [1, 10],
          [2, 2],
        ],
      },
    };
    const currentLinks: StudyMaterialLink[] = [
      {
        materialId: 'bio-1',
        pdfPageStart: 34,
        pdfPageEnd: 34,
        section: '3.2.6 Prenos energie',
        startAnchor: 'Start',
        endAnchor: 'End',
        role: 'primary',
      },
    ];

    const hits = searchStudyIndex(searchIndex, 'mitochondria', {
      subject: 'Biology',
      currentLinks,
      materialsById: STUDY_MATERIAL_BY_ID,
      limit: 5,
    });

    assert.ok(hits.length >= 3);
    assert.equal(hits[0].materialId, 'bio-1');
    assert.equal(hits[0].page, 34);
    assert.equal(hits[0].isFromCurrentQuestion, true);
  });

  it('computes readable paragraph crop and exact word highlight boxes on a page', () => {
    const page: StudyBboxPage = {
      page: 34,
      width: 1000,
      height: 1400,
      source: 'tesseract',
      blocks: [
        {
          x: 0.08,
          y: 0.2,
          w: 0.42,
          h: 0.08,
          text: 'Energia ATP sa tvorí v mitochondriách bunky.',
          words: [
            { x: 0.08, y: 0.2, w: 0.07, h: 0.016, t: 'Energia' },
            { x: 0.16, y: 0.2, w: 0.04, h: 0.016, t: 'ATP' },
            { x: 0.21, y: 0.2, w: 0.02, h: 0.016, t: 'sa' },
            { x: 0.24, y: 0.2, w: 0.05, h: 0.016, t: 'tvorí' },
            { x: 0.30, y: 0.2, w: 0.01, h: 0.016, t: 'v' },
            { x: 0.32, y: 0.2, w: 0.14, h: 0.016, t: 'mitochondriách' },
          ],
        },
      ],
    };

    const res = findWordHighlightBoxesInPage(page, 'ATP', false);
    assert.ok(res);
    assert.equal(res.highlightBoxes.length, 1);
    assert.ok(res.cropBox.w >= 0.42);
    assert.ok(res.cropBox.h >= 0.11);
    assert.ok(res.highlightBoxes[0].x >= res.cropBox.x);
    assert.ok(res.highlightBoxes[0].x + res.highlightBoxes[0].w <= res.cropBox.x + res.cropBox.w);
  });

  it('deduplicates question cutouts and resolves per-option explanations', () => {
    const links: StudyMaterialLink[] = [
      {
        materialId: 'bio-1',
        pdfPageStart: 6,
        pdfPageEnd: 6,
        section: '1.1 Biológia',
        startAnchor: 'Start text here',
        endAnchor: 'End text here',
        role: 'primary',
      },
      {
        materialId: 'bio-1',
        pdfPageStart: 6,
        pdfPageEnd: 6,
        section: '1.1 Biológia',
        startAnchor: 'Duplicate',
        endAnchor: 'Duplicate',
        role: 'supplementary',
      },
    ];
    const items = resolveQuestionCutoutItems(links, undefined, STUDY_MATERIAL_BY_ID);
    assert.equal(items.length, 1);

    const optItems = resolveOptionsCutoutItems(
      {
        BIO_1: {
          a: {
            isCorrect: true,
            explanation: 'Správna možnosť.',
            links: [
              {
                materialId: 'bio-1',
                pdfPageStart: 6,
                pdfPageEnd: 6,
                section: '1.1',
                startAnchor: 'Start',
                endAnchor: 'End',
                boxes: [{ page: 6, x: 0.1, y: 0.2, w: 0.4, h: 0.1 }],
                matchType: 'exact',
              },
            ],
          },
        },
      },
      'BIO_1',
      ['a'],
      { a: 'Text a' },
      STUDY_MATERIAL_BY_ID,
    );
    assert.equal(optItems[0].isCorrect, true);
    assert.equal(optItems[0].cutout?.matchBadge, 'exact');

    const mat = STUDY_MATERIAL_BY_ID.get('bio-1')!;
    assert.equal(getBookCoverStyle(mat).volumeBadge, '1');
    assert.ok(findSectionForPdfPage(mat, 6).length > 0);
  });
});
