import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
// Fonts (ADR 0018), self-hosted so no third-party requests. Archivo with its width
// axis (wdth 62–125%) for text and figures; Roboto Serif with weight and width
// (wdth 50–150%) and its italic for lettering and notes, without its optical-size axis
// (ADR 0019).
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/roboto-serif/wdth.css';
import '@fontsource-variable/roboto-serif/wdth-italic.css';
import './index.css';
import App from './app/App.tsx';
import { AuthProvider } from './auth/AuthProvider.tsx';
import { GameDataProvider } from './data/GameDataProvider.tsx';
import type { VoyageApi } from './data/voyage.ts';
import { voyageApi } from './data/voyageApi.ts';
import { VoyageApiContext } from './data/voyageContext.ts';
import { startMotionSetting } from './settings/motion.ts';
import { startSpeedrunSetting } from './settings/speedrun.ts';
import { startThemeSetting } from './settings/theme.ts';

startThemeSetting();
startMotionSetting();
startSpeedrunSetting();

/** Development only: a made-up week, if the address asks for one (`/voyage?sunday=sea`). */
async function voyageForAddress() {
  const { asksForTrial, createTrialVoyageApi } = await import('./data/voyageTrial/trialVoyage.ts');
  return asksForTrial(window.location.search) ? createTrialVoyageApi() : voyageApi;
}

const render = (voyage: VoyageApi) =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <GameDataProvider>
        <AuthProvider>
          <VoyageApiContext value={voyage}>
            <BrowserRouter basename={import.meta.env.BASE_URL}>
              <App />
            </BrowserRouter>
          </VoyageApiContext>
        </AuthProvider>
      </GameDataProvider>
    </StrictMode>,
  );

if (import.meta.env.DEV) void voyageForAddress().then(render);
else render(voyageApi);
