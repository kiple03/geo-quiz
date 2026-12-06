import { act, renderHook } from '@testing-library/react';
import {
  motionEnabled,
  readMotionChoice,
  saveMotionChoice,
  startMotionSetting,
  useMotion,
} from './motion';

/** A fake `matchMedia` whose reduced-motion answer can change, like the device's. */
function fakeDevice(reduce: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    get matches() {
      return reduce;
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => query),
  );
  return {
    setReduce(value: boolean) {
      reduce = value;
      for (const listener of listeners) listener();
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the animation setting', () => {
  it('follows the device by default', () => {
    fakeDevice(false);
    expect(readMotionChoice()).toBe('device');
    expect(motionEnabled()).toBe(true);

    fakeDevice(true);
    expect(motionEnabled()).toBe(false);
  });

  it('animates nothing where the device cannot be asked (jsdom)', () => {
    expect(motionEnabled()).toBe(false);
  });

  it('overrides the device when turned on or off, and keeps the choice', () => {
    fakeDevice(true);
    saveMotionChoice('on');
    expect(motionEnabled()).toBe(true);
    expect(localStorage.getItem('geoquiz.motion')).toBe('on');

    fakeDevice(false);
    saveMotionChoice('off');
    expect(motionEnabled()).toBe(false);

    saveMotionChoice('device');
    expect(localStorage.getItem('geoquiz.motion')).toBeNull();
    expect(motionEnabled()).toBe(true);
  });

  it('keeps the choice for the visit where storage is blocked', () => {
    fakeDevice(false);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });

    saveMotionChoice('off');
    expect(readMotionChoice()).toBe('off');
    expect(motionEnabled()).toBe(false);

    saveMotionChoice('device');
    expect(readMotionChoice()).toBe('device');
    expect(motionEnabled()).toBe(true);
  });

  it('ignores a stored value it does not know', () => {
    localStorage.setItem('geoquiz.motion', 'sometimes');
    expect(readMotionChoice()).toBe('device');
  });

  it('marks <html> for CSS and follows the device when its preference changes', () => {
    const device = fakeDevice(false);
    startMotionSetting();
    expect(document.documentElement.dataset.motion).toBe('on');

    device.setReduce(true);
    expect(document.documentElement.dataset.motion).toBe('off');

    saveMotionChoice('on');
    expect(document.documentElement.dataset.motion).toBe('on');
  });

  it('gives components the choice and re-renders them when it changes', () => {
    fakeDevice(false);
    const { result } = renderHook(() => useMotion());
    expect(result.current).toMatchObject({ choice: 'device', enabled: true });

    act(() => result.current.setChoice('off'));
    expect(result.current).toMatchObject({ choice: 'off', enabled: false });
  });
});
