import { memo } from 'react';
import type { AppMode } from '../../types.ts';
import { ArrowRightIcon, CheckIcon, ShoppingBagIcon } from '../common/Icons.tsx';
import { HomeDisplayTitle } from './HomeDisplayTitle.tsx';
import { TicketEdge, TicketSeam } from './TicketPrimitives.tsx';
import { FreeTrialStamp, FullSitoStamp } from './TicketStamp.tsx';

interface PricingTicketsProps {
  onStartMode: (mode: AppMode) => void;
  onOpenAccessModal: () => void;
}

export const PricingTickets = memo(function PricingTickets({
  onStartMode,
  onOpenAccessModal,
}: PricingTicketsProps) {
  return (
    <div className="home-pricing-sheet" data-reveal="up">
      <article
        className="home-pricing-ticket"
        aria-label="Free Trial — testovač zadarmo"
      >
        <TicketEdge position="top" borderless />

        <div className="home-pricing-head">
          <h3 className="home-pricing-name">
            <span className="sr-only">Free Trial</span>
            <HomeDisplayTitle
              variant="free-trial"
              className="home-pricing-title-morph"
            />
          </h3>
        </div>

        <div className="home-pricing-body">
          <ul className="home-pricing-list">
            <li>
              <span className="home-pricing-check" aria-hidden="true">
                <CheckIcon className="h-4 w-4 shrink-0" strokeWidth={3} />
              </span>
              <span>Testovač v prehliadači</span>
            </li>
            <li>
              <span className="home-pricing-check" aria-hidden="true">
                <CheckIcon className="h-4 w-4 shrink-0" strokeWidth={3} />
              </span>
              <span>Učenie, opakovanie chýb aj Test</span>
            </li>
            <li>
              <span className="home-pricing-check" aria-hidden="true">
                <CheckIcon className="h-4 w-4 shrink-0" strokeWidth={3} />
              </span>
              <span>Záložky a úspešnosť</span>
            </li>
          </ul>
          <FreeTrialStamp />
        </div>

        <TicketSeam size="md" borderless />

        <div className="home-pricing-stub">
          <div className="home-pricing-price-band">
            <span className="home-pricing-price">0 €</span>
            <span className="home-pricing-period">bez karty</span>
          </div>

          <button
            type="button"
            onClick={() => onStartMode('practice')}
            className="home-pricing-cta home-pricing-cta-free cursor-pointer"
          >
            <span>Skúsiť zadarmo</span>
            <ArrowRightIcon className="home-pricing-cta-icon h-5 w-5 shrink-0" strokeWidth={2.25} />
          </button>
        </div>

        <TicketEdge position="bottom" borderless />
      </article>

      <article
        className="home-pricing-ticket home-pricing-ticket-featured"
        aria-label="Plné SITO — celá sezóna za 19,90 €"
      >
        <TicketEdge position="top" borderless />

        <div className="home-pricing-head">
          <h3 className="home-pricing-name">
            <span className="sr-only">Plné SITO</span>
            <HomeDisplayTitle
              variant="plne-sito"
              className="home-pricing-title-morph"
            />
          </h3>
        </div>

        <div className="home-pricing-body">
          <ul className="home-pricing-list">
            <li>
              <span className="home-pricing-check home-pricing-check-accent" aria-hidden="true">
                <CheckIcon className="h-4 w-4 shrink-0" strokeWidth={3} />
              </span>
              <span>Neobmedzený testovač a modelové testy</span>
            </li>
            <li>
              <span className="home-pricing-check home-pricing-check-accent" aria-hidden="true">
                <CheckIcon className="h-4 w-4 shrink-0" strokeWidth={3} />
              </span>
              <span>LFUK, JLF UK, UPJŠ v jednom účte</span>
            </li>
            <li>
              <span className="home-pricing-check home-pricing-check-accent" aria-hidden="true">
                <CheckIcon className="h-4 w-4 shrink-0" strokeWidth={3} />
              </span>
              <span>SCIO Prírodné vedy + VŠP v cene</span>
            </li>
            <li>
              <span className="home-pricing-check home-pricing-check-accent" aria-hidden="true">
                <CheckIcon className="h-4 w-4 shrink-0" strokeWidth={3} />
              </span>
              <span>Study Notes pre iPad &amp; materiály</span>
            </li>
            <li>
              <span className="home-pricing-check home-pricing-check-accent" aria-hidden="true">
                <CheckIcon className="h-4 w-4 shrink-0" strokeWidth={3} />
              </span>
              <span>Nové sady v sezóne bez doplatkov</span>
            </li>
          </ul>
          <FullSitoStamp />
        </div>

        <TicketSeam size="md" borderless />

        <div className="home-pricing-stub">
          <div className="home-pricing-price-band">
            <span className="home-pricing-price home-pricing-price-accent">19,90 €</span>
            <span className="home-pricing-period">jednorazovo · do 31. 7. 2027</span>
          </div>

          <button
            type="button"
            onClick={onOpenAccessModal}
            className="home-pricing-cta home-pricing-cta-featured cursor-pointer"
          >
            <ShoppingBagIcon className="home-pricing-cta-icon h-5 w-5 shrink-0" strokeWidth={2.25} />
            <span>Kúpiť Plné SITO</span>
          </button>
        </div>

        <TicketEdge position="bottom" borderless />
      </article>
    </div>
  );
});
