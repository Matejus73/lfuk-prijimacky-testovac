import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { AppTooltipLayer } from './components/common/AppTooltipLayer.tsx';
import { revealAppFromBootOverlay } from './utils/bootOverlay.ts';
import { applyDebugSettings, loadStoredDebugSettings } from './utils/debugSettingsCore.ts';

applyDebugSettings(loadStoredDebugSettings());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <AppTooltipLayer />
  </StrictMode>,
);

revealAppFromBootOverlay();
