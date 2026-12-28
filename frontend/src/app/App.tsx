import { Route, Routes } from 'react-router';
// First, as the order of the imports is the order of the stylesheets.
import { gameScreens } from './gameScreens';
import { ownGames } from '../game/games';
import GameScreen from '../game/GameScreen';
import StartScreen from '../game/start/StartScreen';
import VoyageRoundScreen from '../game/voyage/VoyageRoundScreen';
import AccountScreen from '../screens/AccountScreen';
import ConfirmEmailScreen from '../screens/ConfirmEmailScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';
import LeaderboardScreen from '../screens/LeaderboardScreen';
import LeaderboardsScreen from '../screens/LeaderboardsScreen';
import LoginScreen from '../screens/LoginScreen';
import MainMenu from '../screens/MainMenu';
import MyPageScreen from '../screens/MyPageScreen';
import NotFound from '../screens/NotFound';
import PlayerScreen from '../screens/PlayerScreen';
import PrivacyScreen from '../screens/PrivacyScreen';
import RegisterScreen from '../screens/RegisterScreen';
import ResetPasswordScreen from '../screens/ResetPasswordScreen';
import StatisticsScreen from '../screens/StatisticsScreen';
import VoyageScreen from '../screens/VoyageScreen';
import ScoresScreen from '../screens/ScoresScreen';
import ScoresGameScreen from '../screens/scores/ScoresGameScreen';
import ScoresRoundsScreen from '../screens/scores/ScoresRoundsScreen';
import SettingsScreen from '../screens/SettingsScreen';
import AppShell from './AppShell';

/**
 * All routes in one place (ADR 0003). The router and the data and auth providers come
 * from the caller: main.tsx in the app, `renderApp()` in tests.
 */
function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<MainMenu />} />
        {/* The games of their own (ADR 0074); a fixed path goes before one with `:modeId`. */}
        {ownGames.map(({ id, page }) => {
          const { Start, Play, Scores, Leaderboard } = gameScreens[id];
          return (
            <Route key={id}>
              <Route path={`games/${page}`} element={<Start />} />
              <Route path={`play/${page}`} element={<Play />} />
              {Scores && <Route path={`scores/${page}`} element={<Scores />} />}
              {Leaderboard && <Route path={`leaderboard/${page}`} element={<Leaderboard />} />}
            </Route>
          );
        })}
        <Route path="games/:modeId" element={<StartScreen />} />
        <Route path="play/voyage" element={<VoyageRoundScreen />} />
        <Route path="play/:modeId" element={<GameScreen />} />
        <Route path="login" element={<LoginScreen />} />
        <Route path="register" element={<RegisterScreen />} />
        <Route path="me" element={<MyPageScreen />} />
        <Route path="players/:username" element={<PlayerScreen />} />
        <Route path="scores" element={<ScoresScreen />} />
        <Route path="scores/rounds" element={<ScoresRoundsScreen />} />
        <Route path="scores/:modeId" element={<ScoresGameScreen />} />
        <Route path="account" element={<AccountScreen />} />
        <Route path="settings" element={<SettingsScreen />} />
        <Route path="privacy" element={<PrivacyScreen />} />
        <Route path="forgot-password" element={<ForgotPasswordScreen />} />
        <Route path="reset-password" element={<ResetPasswordScreen />} />
        <Route path="confirm-email" element={<ConfirmEmailScreen />} />
        <Route path="leaderboard" element={<LeaderboardsScreen />} />
        <Route path="leaderboard/:modeId" element={<LeaderboardScreen />} />
        <Route path="statistics" element={<StatisticsScreen />} />
        <Route path="voyage" element={<VoyageScreen />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

export default App;
