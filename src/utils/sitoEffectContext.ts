import { createContext, useContext } from 'react';
import {
  DEFAULT_LOGO_GAP,
  DEFAULT_LOGO_GRID_SIZE,
  DEFAULT_LOGO_HOVER_HOLE,
  DEFAULT_LOGO_HOVER_RADIUS,
  DEFAULT_LOGO_LOAD_SPEED,
  DEFAULT_LOGO_ROUGHNESS,
  DEFAULT_LOGO_RUGGEDNESS,
  DEFAULT_LOGO_SDF_RANDOMNESS,
  DEFAULT_LOGO_SMOOTHNESS,
} from './debugSettings.ts';

export interface SitoEffectSettings {
  hoverHole: number;
  cursorRadius: number;
  loadSpeed: number;
  gap: number;
  gridSize: number;
  smoothness: number;
  sdfRandomness: number;
  ruggedness: number;
  roughness: number;
}

export const DEFAULT_SITO_EFFECT_SETTINGS: SitoEffectSettings = {
  hoverHole: DEFAULT_LOGO_HOVER_HOLE,
  cursorRadius: DEFAULT_LOGO_HOVER_RADIUS,
  loadSpeed: DEFAULT_LOGO_LOAD_SPEED,
  gap: DEFAULT_LOGO_GAP,
  gridSize: DEFAULT_LOGO_GRID_SIZE,
  smoothness: DEFAULT_LOGO_SMOOTHNESS,
  sdfRandomness: DEFAULT_LOGO_SDF_RANDOMNESS,
  ruggedness: DEFAULT_LOGO_RUGGEDNESS,
  roughness: DEFAULT_LOGO_ROUGHNESS,
};

export const SitoEffectContext = createContext<SitoEffectSettings>(DEFAULT_SITO_EFFECT_SETTINGS);

export function useSitoEffectSettings(): SitoEffectSettings {
  return useContext(SitoEffectContext);
}
