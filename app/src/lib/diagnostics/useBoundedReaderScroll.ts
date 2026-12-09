import { useLocalStorage } from '@a-type/ui';

export function useBoundedReaderScroll() {
  const [stored, setBounded] = useLocalStorage(
    'margins:diagnostics:bounded-reader-scroll',
    false,
  );
  return [stored === true, setBounded] as const;
}
