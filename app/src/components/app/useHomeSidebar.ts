import { useLocalStorage } from '@a-type/ui';

export function useHomeSidebar() {
  return useLocalStorage('margins:home-sidebar-expanded', true);
}
