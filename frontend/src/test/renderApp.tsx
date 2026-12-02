import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '../app/App';
import { AuthProvider } from '../auth/AuthProvider';
import type { AuthApi } from '../data/auth';
import { GameDataProvider } from '../data/GameDataProvider';
import type { DatasetLoaders } from '../data/load';
import { fakeAuthApi, fixtureLoaders } from './fixtures';

interface RenderAppOptions {
  /** Replaces some dataset loaders; the others resolve with the fixture data. */
  loaders?: Partial<DatasetLoaders>;
  /** Replaces some account calls; by default nobody is logged in (`fakeAuthApi`). */
  auth?: Partial<AuthApi>;
}

/** Renders the whole app at `path`, with the same providers as main.tsx. */
export function renderApp(path = '/', { loaders, auth }: RenderAppOptions = {}) {
  return render(
    <GameDataProvider loaders={{ ...fixtureLoaders, ...loaders }}>
      <AuthProvider api={{ ...fakeAuthApi(), ...auth }}>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </AuthProvider>
    </GameDataProvider>,
  );
}
