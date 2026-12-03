import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/geist';
import '@fontsource-variable/ibm-plex-sans';
import '@fontsource-variable/source-sans-3';
import './index.css';
import App from './App.tsx';
import { AppTooltipLayer } from './components/common/AppTooltipLayer.tsx';
import { applyDebugSettings, loadStoredDebugSettings } from './utils/debugSettings.ts';

applyDebugSettings(loadStoredDebugSettings());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <AppTooltipLayer />
  </StrictMode>,
);
