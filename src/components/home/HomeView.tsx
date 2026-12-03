import { memo, useEffect, useRef, useState } from 'react';
import sieveCutoutUrl from '../../assets/collage/sieve-cutout.png';
import sieveHeadCutoutUrl from '../../assets/collage/sieve-head-cutout.png';
import studentCutoutUrl from '../../assets/collage/student-cutout.png';
import type { AppMode, SchoolDefinition } from '../../types.ts';
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  CopyIcon,
  SchoolIcon,
} from '../common/Icons.tsx';
import { SitoLogoMorph } from '../common/SitoLogoMorph.tsx';

interface HomeViewProps {
  activeSchool: SchoolDefinition;
  onStartMode: (mode: AppMode) => void;
  onOpenSchools: () => void;
}

const SITO_POINTS = [
  'Všetky otázky a režimy otvorené',
  'Adaptívne opakovanie chýb v cene',
  'Reálne -4 / +4 bodovanie ako na skúške',
];

const OTHER_POINTS = [
  'Doplatok za každý ďalší predmet',
  'Časovo obmedzený prístup na mesiace',
  'PDFká a zastaraný web z roku 2006',
];

const CONTACT_EMAIL = 'ahoj@prejdisitom.sk';

export const HomeView = memo(function HomeView({
  activeSchool,
  onStartMode,
  onOpenSchools,
}: HomeViewProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [emailCopied, setEmailCopied] = useState(false);

  useEffect(() => {
    const container = rootRef.current;
    if (!container) return;

    const nodes = Array.from(container.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (nodes.length === 0) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      nodes.forEach((node) => {
        node.dataset.revealed = 'true';
      });
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const target = entry.target as HTMLElement;
            target.dataset.revealed = 'true';
            observer.unobserve(target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -36px 0px' },
    );

    nodes.forEach((node) => observer.observe(node));

    return () => {
      observer.disconnect();
    };
  }, []);

  const handleScrollToContent = () => {
    const el = rootRef.current?.querySelector('#home-compare');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCopyEmail = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(CONTACT_EMAIL).catch(() => {});
    }
    setEmailCopied(true);
    window.setTimeout(() => setEmailCopied(false), 1800);
  };

  return (
    <div ref={rootRef} className="home-view view-fade-enter">
      {/* 1. HERO */}
      <section className="home-hero-section" aria-label="SITO">
        <div className="home-collage-layer" aria-hidden="true">
          <img
            src={sieveCutoutUrl}
            alt=""
            className="home-cutout home-cutout-sieve"
            draggable={false}
          />
          <img
            src={studentCutoutUrl}
            alt=""
            className="home-cutout home-cutout-hero-student"
            draggable={false}
          />
        </div>

        <div className="home-hero-center">
          <SitoLogoMorph className="home-hero-logo" ariaLabel="SITO Logo" />

          <button
            type="button"
            onClick={() => onStartMode('practice')}
            className="home-hero-cta cursor-pointer"
          >
            <span className="home-hero-cta-text">Prejdi sitom</span>
            <ArrowRightIcon className="home-hero-cta-arrow h-5 w-5 shrink-0" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleScrollToContent}
          className="home-scroll-cue cursor-pointer"
          aria-label="Posunúť nižšie"
        >
          <span>Neostaň v site</span>
          <ChevronDownIcon className="home-scroll-cue-icon h-4 w-4" />
        </button>
      </section>

      {/* 2. PRICE COMPARISON */}
      <section
        id="home-compare"
        className="home-section home-compare-section"
        aria-labelledby="home-compare-title"
      >
        <div className="home-section-header home-section-header-center" data-reveal="up">
          <h2 id="home-compare-title" className="home-section-title">
            Koľko stojí <span className="font-sito home-sito-inline">SITO</span>?
          </h2>
        </div>

        <div className="home-compare-versus" data-reveal="up">
          <article className="home-compare-card home-compare-card-sito">
            <div className="home-compare-card-head">
              <h3 className="home-compare-card-title home-compare-card-title-sito font-sito">
                SITO
              </h3>
              <span className="home-compare-tag">Pre študentov</span>
            </div>

            <div className="home-compare-price-block">
              <span className="home-compare-price home-compare-price-sito">4.99 €</span>
              <span className="home-compare-price-note">jednorazovo · neobmedzený prístup</span>
            </div>

            <ul className="home-compare-list">
              {SITO_POINTS.map((point) => (
                <li key={point} className="home-compare-item home-compare-item-sito">
                  <CheckIcon className="home-compare-icon-yes h-4 w-4 shrink-0" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </article>

          <div className="home-compare-vs font-sito" aria-hidden="true">
            VS
          </div>

          <article className="home-compare-card home-compare-card-ugly">
            <div className="home-compare-card-head">
              <h3 className="home-compare-card-title home-compare-card-title-ugly">
                Kurzy a portály
              </h3>
            </div>

            <div className="home-compare-price-block">
              <span className="home-compare-price home-compare-price-ugly">150 – 450 €</span>
              <span className="home-compare-price-note-ugly">
                za prípravný kurz alebo mesačné balíky
              </span>
            </div>

            <ul className="home-compare-list">
              {OTHER_POINTS.map((point) => (
                <li key={point} className="home-compare-item home-compare-item-ugly">
                  <CloseIcon className="home-compare-icon-no h-4 w-4 shrink-0" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>

        <div className="home-compare-cta-wrap" data-reveal="up">
          <button
            type="button"
            onClick={() => onStartMode('practice')}
            className="home-hero-cta cursor-pointer"
          >
            <span className="home-hero-cta-text">Prejdi sitom</span>
            <ArrowRightIcon className="home-hero-cta-arrow h-5 w-5 shrink-0" />
          </button>
        </div>
      </section>

      {/* 3. ABOUT */}
      <section className="home-section home-about-section" aria-labelledby="home-about-title">
        <div className="home-about-grid">
          <div className="home-about-media" data-reveal="left">
            <img
              src={sieveHeadCutoutUrl}
              alt="Študentka so sitkom na hlave"
              className="home-cutout-card home-cutout-about-sieve-head"
              draggable={false}
            />
          </div>

          <div className="home-about-copy" data-reveal="right">
            <h2 id="home-about-title" className="home-section-title">
              Od študentov pre študentov.
            </h2>
            <p className="home-lead">
              Žiadne platené kurzy — len rýchly trenažér pre <strong>{activeSchool.name}</strong>.
            </p>

            <button
              type="button"
              onClick={onOpenSchools}
              className="home-btn home-btn-secondary cursor-pointer"
            >
              <SchoolIcon className="h-4 w-4 shrink-0" />
              <span>Školy ({activeSchool.shortName})</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4. FOOTER WITH CONTACTS */}
      <footer className="home-footer" aria-label="Kontakt a navigácia">
        <div className="home-footer-inner">
          <div className="home-footer-brand">
            <span className="home-footer-sito font-sito">PREJDI SITOM.</span>
            <span className="home-footer-meta">Neoficiálny trenažér · {activeSchool.shortName}</span>
          </div>

          <div className="home-footer-contacts">
            <div className="home-footer-email-group">
              <a href={`mailto:${CONTACT_EMAIL}`} className="home-footer-link">
                {CONTACT_EMAIL}
              </a>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="home-contact-copy cursor-pointer"
                aria-label="Skopírovať email"
              >
                {emailCopied ? (
                  <CheckIcon className="h-3.5 w-3.5" />
                ) : (
                  <CopyIcon className="h-3.5 w-3.5" />
                )}
                <span>{emailCopied ? 'Skopírované' : 'Kopírovať'}</span>
              </button>
            </div>
            <span className="home-footer-social">@prejdisitom</span>
          </div>

          <div className="home-footer-nav">
            <button
              type="button"
              onClick={() => onStartMode('practice')}
              className="home-contact-text-btn cursor-pointer"
            >
              Učiť sa
            </button>
            <button
              type="button"
              onClick={() => onStartMode('test')}
              className="home-contact-text-btn cursor-pointer"
            >
              Test
            </button>
            <button
              type="button"
              onClick={onOpenSchools}
              className="home-contact-text-btn cursor-pointer"
            >
              Školy
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
});
