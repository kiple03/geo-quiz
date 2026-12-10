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
import { startMotionSetting } from './settings/motion.ts';
import { startSpeedrunSetting } from './settings/speedrun.ts';
import { startThemeSetting } from './settings/theme.ts';

startThemeSetting();
startMotionSetting();
startSpeedrunSetting();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameDataProvider>
      <AuthProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <App />
        </BrowserRouter>
      </AuthProvider>
    </GameDataProvider>
  </StrictMode>,
);
