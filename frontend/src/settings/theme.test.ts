import { act, renderHook } from '@testing-library/react';
import { readThemeChoice, saveThemeChoice, startThemeSetting, useTheme } from './theme';

let stop: (() => void) | undefined;

afterEach(() => {
  stop?.();
  stop = undefined;
  vi.restoreAllMocks();
  // Back to the default, also the module's memory of a failed save.
  saveThemeChoice('day');
});

describe('the theme setting', () => {
  it('is day by default, whatever the device prefers', () => {
    expect(readThemeChoice()).toBe('day');
    stop = startThemeSetting();
    expect(document.documentElement.dataset.theme).toBe('day');
  });

  it('keeps night or the device setting, and forgets day', () => {
    stop = startThemeSetting();
    saveThemeChoice('night');
    expect(readThemeChoice()).toBe('night');
    expect(localStorage.getItem('geoquiz.theme')).toBe('night');
    expect(document.documentElement.dataset.theme).toBe('night');

    saveThemeChoice('device');
    expect(localStorage.getItem('geoquiz.theme')).toBe('device');
    expect(document.documentElement.dataset.theme).toBe('device');

    saveThemeChoice('day');
    expect(localStorage.getItem('geoquiz.theme')).toBeNull();
    expect(document.documentElement.dataset.theme).toBe('day');
  });

  it('ignores a stored value it does not know', () => {
    localStorage.setItem('geoquiz.theme', 'dusk');
    expect(readThemeChoice()).toBe('day');
  });

  it('keeps the choice for the visit where storage is blocked', () => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('Blocked', 'SecurityError');
      });
    }

    saveThemeChoice('night');
    expect(readThemeChoice()).toBe('night');

    saveThemeChoice('day');
    expect(readThemeChoice()).toBe('day');
  });

  it('follows another tab, also after a save here failed', () => {
    stop = startThemeSetting();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    saveThemeChoice('night');
    expect(readThemeChoice()).toBe('night');

    // Another tab stores "device" and this one hears of it.
    setItem.mockRestore();
    localStorage.setItem('geoquiz.theme', 'device');
    window.dispatchEvent(new StorageEvent('storage', { key: 'geoquiz.theme', newValue: 'device' }));
    expect(readThemeChoice()).toBe('device');
    expect(document.documentElement.dataset.theme).toBe('device');
  });

  it('gives components the choice and re-renders them when it changes', () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.choice).toBe('day');

    act(() => result.current.setChoice('night'));
    expect(result.current.choice).toBe('night');
  });
});
