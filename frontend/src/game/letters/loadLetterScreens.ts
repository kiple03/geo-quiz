import { loadOnce } from '../../ui/lazy';

/**
 * The screens of A to Z, in a file of their own (ADR 0077): who only opens the home page doesn't
 * download them. The tile asks for them as soon as it is pointed at.
 */
export const loadLetterScreens = loadOnce(async () => {
  const [collection, letter] = await Promise.all([
    import('./CollectionScreen'),
    import('./LetterScreen'),
  ]);
  return { Collection: collection.default, Letter: letter.default };
});

export type LetterScreens = Awaited<ReturnType<typeof loadLetterScreens>>;
