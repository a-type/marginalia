import type { ParsedLocation } from '@tanstack/react-router';

export function getScrollRestorationKey(location: ParsedLocation) {
  return location.pathname === '/'
    ? 'margins-home'
    : location.state.__TSR_key || location.href;
}
