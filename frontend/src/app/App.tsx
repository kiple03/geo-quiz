import { Route, Routes } from 'react-router';
import AreasScreen from '../game/areas/AreasScreen';
import AreasStartScreen from '../game/areas/AreasStartScreen';
import FillScreen from '../game/fill/FillScreen';
import FillStartScreen from '../game/fill/FillStartScreen';
import GameScreen from '../game/GameScreen';
import StartScreen from '../game/start/StartScreen';
import VoyageRoundScreen from '../game/voyage/VoyageRoundScreen';
import AccountScreen from '../screens/AccountScreen';
import AreasLeaderboard from '../screens/leaderboard/AreasLeaderboard';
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
import AreasScoresScreen from '../screens/scores/AreasScoresScreen';
import FillScoresScreen from '../screens/scores/FillScoresScreen';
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
        <Route path="games/fill-the-map" element={<FillStartScreen />} />
        <Route path="games/states-and-counties" element={<AreasStartScreen />} />
        <Route path="games/:modeId" element={<StartScreen />} />
        {/* Games of their own, not modes (ADRs 0047, 0068, 0069). */}
        <Route path="play/fill-the-map" element={<FillScreen />} />
        <Route path="play/states-and-counties" element={<AreasScreen />} />
        <Route path="play/voyage" element={<VoyageRoundScreen />} />
        <Route path="play/:modeId" element={<GameScreen />} />
        <Route path="login" element={<LoginScreen />} />
        <Route path="register" element={<RegisterScreen />} />
        <Route path="me" element={<MyPageScreen />} />
        <Route path="players/:username" element={<PlayerScreen />} />
        <Route path="scores" element={<ScoresScreen />} />
        <Route path="scores/rounds" element={<ScoresRoundsScreen />} />
        <Route path="scores/fill-the-map" element={<FillScoresScreen />} />
        <Route path="scores/states-and-counties" element={<AreasScoresScreen />} />
        <Route path="scores/:modeId" element={<ScoresGameScreen />} />
        <Route path="account" element={<AccountScreen />} />
        <Route path="settings" element={<SettingsScreen />} />
        <Route path="privacy" element={<PrivacyScreen />} />
        <Route path="forgot-password" element={<ForgotPasswordScreen />} />
        <Route path="reset-password" element={<ResetPasswordScreen />} />
        <Route path="confirm-email" element={<ConfirmEmailScreen />} />
        <Route path="leaderboard" element={<LeaderboardsScreen />} />
        <Route path="leaderboard/states-and-counties" element={<AreasLeaderboard />} />
        <Route path="leaderboard/:modeId" element={<LeaderboardScreen />} />
        <Route path="statistics" element={<StatisticsScreen />} />
        <Route path="voyage" element={<VoyageScreen />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

export default App;
