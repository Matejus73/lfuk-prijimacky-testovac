import { memo } from 'react';
import { SitoTextMorph, type SitoTextHoverMode } from './SitoTextMorph.tsx';

export type SitoLogoHoverMode = Exclude<SitoTextHoverMode, 'none'>;

interface SitoLogoMorphProps {
  className?: string;
  ariaLabel?: string;
  hoverHole?: number;
  hoverMode?: SitoLogoHoverMode;
  playIntro?: boolean;
  hovered?: boolean;
  cursorRadius?: number;
  loadSpeed?: number;
  letterSpacing?: number;
  gridSize?: number;
  smoothness?: number;
  sdfRandomness?: number;
  ruggedness?: number;
  roughness?: number;
}

export const SitoLogoMorph = memo(function SitoLogoMorph({
  ariaLabel = 'SITO Logo',
  ...props
}: SitoLogoMorphProps) {
  return <SitoTextMorph text="SITO" ariaLabel={ariaLabel} {...props} />;
});
