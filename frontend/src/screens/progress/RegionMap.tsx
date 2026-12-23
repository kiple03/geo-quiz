import { useLayoutEffect, useRef } from 'react';
import { REGION_PICTURE } from './regionPicture';

/** A region's small map in the list, in the globe's colours. Its text says the same. */
function RegionMap({ picture }: { picture: CanvasImageSource | undefined }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (picture) ref.current?.getContext('2d')?.drawImage(picture, 0, 0);
  }, [picture]);
  return <canvas ref={ref} className="region-map" {...REGION_PICTURE} aria-hidden="true" />;
}

export default RegionMap;
