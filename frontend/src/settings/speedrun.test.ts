import { act, renderHook } from '@testing-library/react';
import {
  autoAdvanceFor,
  readSpeedrunChoice,
  saveSpeedrunChoice,
  SPEEDRUN_PAUSE_MS,
  startSpeedrunSetting,
  useSpeedrun,
} from './speedrun';

afterEach(() => {
  vi.restoreAllMocks();
  // Back to the default, also the module's memory of a failed save.
  saveSpeedrunChoice('off');
});

describe('the speedrun setting', () => {
  it('is off by default, and on moves on after a right answer by itself after a second', () => {
    expect(readSpeedrunChoice()).toBe('off');
    expect(autoAdvanceFor('off')).toBeNull();
    expect(autoAdvanceFor('on')).toBe(SPEEDRUN_PAUSE_MS);
    expect(SPEEDRUN_PAUSE_MS).toBe(1000);
  });

  it('keeps on and forgets off', () => {
    saveSpeedrunChoice('on');
    expect(localStorage.getItem('geoquiz.speedrun')).toBe('on');
    saveSpeedrunChoice('off');
    expect(localStorage.getItem('geoquiz.speedrun')).toBeNull();
  });

  it('keeps the choice for the visit where storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    saveSpeedrunChoice('on');
    expect(readSpeedrunChoice()).toBe('on');
  });

  it('follows another tab, and re-renders components', () => {
    const stop = startSpeedrunSetting();
    const { result } = renderHook(() => useSpeedrun());
    expect(result.current.choice).toBe('off');

    localStorage.setItem('geoquiz.speedrun', 'on');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'geoquiz.speedrun' }));
    });
    expect(result.current.choice).toBe('on');
    stop();
  });
});
