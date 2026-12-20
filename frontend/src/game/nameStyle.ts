import type { CSSProperties } from 'react';

/**
 * The style for a prompt's name: on a wide screen (game.css, ADR 0041) its size follows its
 * length, so every name, "Saint Helena, Ascension and Tristan da Cunha" too, fits on one
 * line and the window keeps its size. Elsewhere the name may wrap, and this isn't read.
 * `flag`: a flag goes before the name, taking about two letters' room.
 */
export const nameStyle = (name: string, { flag = false } = {}): CSSProperties =>
  ({ '--name-letters': name.length + (flag ? 2 : 0) }) as CSSProperties;

/**
 * The style for a name that may wrap between its words, beside the map (MapClickPlay.css): as
 * large as its longest word allows, so no word runs out of the column, and smaller for a long
 * name of many words, so it doesn't take too many lines.
 */
export const wrappingNameStyle = (name: string): CSSProperties =>
  ({
    ...nameStyle(name),
    '--longest-word': Math.max(...name.split(/[\s-]+/).map((word) => word.length)),
  }) as CSSProperties;
