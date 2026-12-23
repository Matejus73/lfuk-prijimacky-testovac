import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  STUDY_MATERIALS,
  getStudyMaterialById,
} from '../src/data/studyMaterials.ts';
import {
  fetchLocalStudyAvailability,
  filterStudyMaterials,
  formatStudyFileSize,
  formatStudyPageRange,
  getDriveStudyUrl,
  getLocalStudyPdfUrl,
  sortStudyLinks,
} from '../src/utils/studyMaterialsUtils.ts';
import type { QuestionStudyLinksMap, StudyMaterialLink } from '../src/types.ts';

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), 'utf8')) as T;
}

describe('studyMaterials catalog & utils', () => {
  it('contains all 84 downloaded Bio+Chem maturita materials with unique IDs', () => {
    assert.equal(STUDY_MATERIALS.length, 84);
    const ids = new Set(STUDY_MATERIALS.map((item) => item.id));
    assert.equal(ids.size, 84);
    for (const item of STUDY_MATERIALS) {
      assert.ok(item.pages >= 1, `Invalid page count for ${item.id}`);
      assert.ok(item.driveId.length > 5, `Missing driveId for ${item.id}`);
      assert.equal(getStudyMaterialById(item.id)?.id, item.id);
    }
  });

  it('formats local PDF URLs with optional page fragment and Drive URLs', () => {
    assert.equal(
      getLocalStudyPdfUrl('bio-1', 14, '/lfuk-prijimacky-testovac/'),
      '/lfuk-prijimacky-testovac/study-materials/bio-1.pdf#page=14',
    );
    assert.equal(
      getLocalStudyPdfUrl('chem-zmaturuj', undefined, '/app'),
      '/app/study-materials/chem-zmaturuj.pdf',
    );
    assert.equal(
      getDriveStudyUrl('abc123'),
      'https://drive.google.com/file/d/abc123/view',
    );
  });

  it('formats printed and PDF page ranges including spread side hints', () => {
    assert.deepEqual(formatStudyPageRange(14, 16, 13, 15), {
      primary: 'Book pp. 13–15',
      secondary: 'PDF pp. 14–16',
    });
    assert.deepEqual(formatStudyPageRange(22, 22, 42, 42, 'left'), {
      primary: 'Book p. 42 (left)',
      secondary: 'PDF p. 22',
    });
    assert.deepEqual(formatStudyPageRange(3, 5), {
      primary: 'PDF pp. 3–5',
      secondary: null,
    });
  });

  it('formats file sizes cleanly', () => {
    assert.equal(formatStudyFileSize(512_000), '500 KB');
    assert.equal(formatStudyFileSize(2_500_000), '2.4 MB');
    assert.equal(formatStudyFileSize(140_920_000), '134 MB');
  });

  it('filters materials by subject, category, and search query', () => {
    const chemBooks = filterStudyMaterials(STUDY_MATERIALS, {
      subject: 'Chemistry',
      category: 'textbook',
      query: '',
    });
    assert.equal(chemBooks.length, 4);

    const genetika = filterStudyMaterials(STUDY_MATERIALS, {
      subject: 'Biology',
      category: 'all',
      query: 'genetika',
    });
    assert.ok(genetika.length >= 1);

    const biologiaNoDiacritics = filterStudyMaterials(STUDY_MATERIALS, {
      subject: 'all',
      category: 'all',
      query: 'biologia',
    });
    assert.ok(biologiaNoDiacritics.length >= 1);

    const chemiaNoDiacritics = filterStudyMaterials(STUDY_MATERIALS, {
      subject: 'all',
      category: 'all',
      query: 'chemia',
    });
    assert.ok(chemiaNoDiacritics.length >= 1);

    const clovekNoDiacritics = filterStudyMaterials(STUDY_MATERIALS, {
      subject: 'Biology',
      category: 'all',
      query: 'clovek',
    });
    assert.ok(clovekNoDiacritics.length >= 1);
  });

  it('fetchLocalStudyAvailability returns an empty Set on 404 and network errors', async () => {
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = async () =>
        new Response('not found', {
          status: 404,
          headers: { 'content-type': 'text/plain' },
        });
      const notFoundResult = await fetchLocalStudyAvailability();
      assert.ok(notFoundResult instanceof Set);
      assert.equal(notFoundResult.size, 0);

      globalThis.fetch = async () => {
        throw new TypeError('network down');
      };
      const errorResult = await fetchLocalStudyAvailability();
      assert.ok(errorResult instanceof Set);
      assert.equal(errorResult.size, 0);

      globalThis.fetch = async () =>
        new Response('<html></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      const htmlResult = await fetchLocalStudyAvailability();
      assert.ok(htmlResult instanceof Set);
      assert.equal(htmlResult.size, 0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('sorts primary study links ahead of supplementary links', () => {
    const sample: StudyMaterialLink[] = [
      {
        materialId: 'bio-rp-01-45c938',
        pdfPageStart: 1,
        pdfPageEnd: 1,
        section: 'Notes',
        startAnchor: 'Start',
        endAnchor: 'End',
        role: 'supplementary',
      },
      {
        materialId: 'bio-1',
        pdfPageStart: 14,
        pdfPageEnd: 15,
        section: '3.1 Bunka',
        startAnchor: 'Start',
        endAnchor: 'End',
        role: 'primary',
      },
    ];
    const sorted = sortStudyLinks(sample);
    assert.equal(sorted[0].role, 'primary');
    assert.equal(sorted[1].role, 'supplementary');
  });
});

describe('studyLinks question mappings', () => {
  const cases: Array<{ subject: string; questionsPath: string; linksPath: string }> = [
    {
      subject: 'Biology',
      questionsPath: '../src/data/OtazkyBio.json',
      linksPath: '../src/data/studyLinksBio.json',
    },
    {
      subject: 'Chemistry',
      questionsPath: '../src/data/OtazkyChem.json',
      linksPath: '../src/data/studyLinksChem.json',
    },
  ];

  for (const { subject, questionsPath, linksPath } of cases) {
    it(`covers all 1,000 ${subject} questions with valid bounds and anchors`, () => {
      const questions = readJson<Array<{ id: string }>>(questionsPath);
      const linksMap = readJson<QuestionStudyLinksMap>(linksPath);

      assert.equal(questions.length, 1000);
      assert.equal(Object.keys(linksMap).length, 1000);

      for (const question of questions) {
        const links = linksMap[question.id];
        assert.ok(Array.isArray(links) && links.length >= 1 && links.length <= 3, `Invalid links for ${question.id}`);
        assert.equal(links[0].role, 'primary', `First link must be primary for ${question.id}`);
        assert.equal(
          links.filter((link) => link.role === 'primary').length,
          1,
          `Expected exactly one primary link for ${question.id}`,
        );

        const seenMaterials = new Set<string>();
        for (const link of links) {
          assert.ok(!seenMaterials.has(link.materialId), `Duplicate material ${link.materialId} for ${question.id}`);
          seenMaterials.add(link.materialId);

          const material = getStudyMaterialById(link.materialId);
          assert.ok(material, `Unknown material ${link.materialId} for ${question.id}`);
          assert.ok(
            link.pdfPageStart >= 1 && link.pdfPageStart <= link.pdfPageEnd && link.pdfPageEnd <= material.pages,
            `Out-of-range pages ${link.pdfPageStart}-${link.pdfPageEnd} for ${link.materialId} (${question.id})`,
          );
          if (material.category === 'textbook' || material.category === 'supplement') {
            assert.equal(typeof link.printedPageStart, 'number', `Missing printedPageStart for ${question.id}`);
          }
          if (material.isSpread) {
            assert.ok(
              link.spreadSide === 'left' || link.spreadSide === 'right' || link.spreadSide === 'both',
              `Missing spreadSide for ${question.id} (${link.materialId})`,
            );
          }
          assert.ok(link.section.trim().length > 0, `Empty section for ${question.id}`);
          assert.ok(link.startAnchor.trim().length >= 10, `Short startAnchor for ${question.id}`);
          assert.ok(link.endAnchor.trim().length >= 10, `Short endAnchor for ${question.id}`);
        }
      }
    });
  }
});
