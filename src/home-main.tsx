import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './home.css';
import { HomeView } from './components/home/HomeView.tsx';
import { getSchoolById } from './data/schools.ts';
import type { AppMode } from './types.ts';
import { revealAppFromBootOverlay } from './utils/bootOverlay.ts';
import { applyDebugSettings, loadStoredDebugSettings } from './utils/debugSettingsCore.ts';
import { loadStoredSelectedSchoolId } from './utils/schoolStorage.ts';

applyDebugSettings(loadStoredDebugSettings());

const activeSchool = getSchoolById(loadStoredSelectedSchoolId());

const handleStartMode = (mode: AppMode) => {
  const url = new URL('./index.html', window.location.href);
  url.searchParams.set('mode', mode);
  window.location.href = url.toString();
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <main className="home-standalone-shell">
      <HomeView activeSchool={activeSchool} onStartMode={handleStartMode} />
    </main>
  </StrictMode>,
);

revealAppFromBootOverlay();
