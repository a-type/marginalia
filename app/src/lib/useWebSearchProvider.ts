import { useLocalStorage } from '@a-type/ui';
import {
  defaultWebSearchProvider,
  isWebSearchProviderId,
  webSearchProviderStorageKey,
} from './webSearch';
import type { WebSearchProviderId } from './webSearch';

export function useWebSearchProvider() {
  const [stored, setProvider] = useLocalStorage<WebSearchProviderId>(
    webSearchProviderStorageKey,
    defaultWebSearchProvider,
  );
  const provider = isWebSearchProviderId(stored)
    ? stored
    : defaultWebSearchProvider;
  return [provider, setProvider] as const;
}
