import { createContext, useContext } from 'react';
import { accountApi, type AccountApi } from './account';

/**
 * The account API (ADR 0017) for the screens below it. The app uses the real one (the
 * default); tests provide `fakeAccountApi()` through `renderApp(path, { account })`.
 */
export const AccountApiContext = createContext<AccountApi>(accountApi);

export const useAccountApi = (): AccountApi => useContext(AccountApiContext);
