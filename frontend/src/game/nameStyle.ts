import type { CSSProperties } from 'react';

/**
 * The style for a prompt's name: on a wide screen (game.css, ADR 0041) its size follows its
 * length, so every name, "Saint Helena, Ascension and Tristan da Cunha" too, fits on one
 * line and the window keeps its size. Elsewhere the name may wrap, and this isn't read.
 * `flag`: a flag goes before the name, taking about two letters' room.
 */
export const nameStyle = (name: string, { flag = false } = {}): CSSProperties =>
  ({ '--name-letters': name.length + (flag ? 2 : 0) }) as CSSProperties;
