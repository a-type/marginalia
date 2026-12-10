import { useLocalStorage } from '@a-type/ui';

export function useShowHomeOnStartup() {
  return useLocalStorage('margins:showHomeOnStartup', false);
}

export function getShowHomeOnStartup() {
  return localStorage.getItem('margins:showHomeOnStartup') === 'true';
}
