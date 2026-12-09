import { useEffect, useState } from 'react';
import type { RoughGenerator } from 'roughjs/bin/generator';
import { loadRoughGenerator } from './loadRough';

/**
 * Rough.js's generator once its chunk has loaded; null until then, and for good if it
 * can't load (a hand-drawn thing then shows its plain fallback).
 */
export function useRoughGenerator(): RoughGenerator | null {
  const [generator, setGenerator] = useState<RoughGenerator | null>(null);
  useEffect(() => {
    let current = true;
    loadRoughGenerator().then(
      (loaded) => {
        if (current) setGenerator(loaded);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, []);
  return generator;
}
