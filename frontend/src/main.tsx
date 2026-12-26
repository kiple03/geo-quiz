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

/**
 * The page's own letters (index.html loads them early), so that it doesn't begin with others and
 * then change. Not for long: with a slow connection it begins without them.
 */
const FONTS_MS = 800;
const lettersReady = () =>
  Promise.race([
    Promise.allSettled(
      [
        '1em "Archivo Variable"',
        '1em "Roboto Serif Variable"',
        'italic 1em "Roboto Serif Variable"',
      ].map((font) => document.fonts.load(font)),
    ),
    new Promise((resolve) => setTimeout(resolve, FONTS_MS)),
  ]);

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

await lettersReady();
render(import.meta.env.DEV ? await voyageForAddress() : voyageApi);
