import {
  LEGACY_NOOP_CALLBACK,
  NOOP_CALLBACK,
  parseCallbackData,
} from '../ui/carousel.js';

/**
 * Navigation and view-switch buttons stay usable for everyone. Album and
 * download actions remain restricted to whitelisted users.
 */
export function isCarouselControl(data: string | undefined): boolean {
  if (!data) return false;
  if (data === NOOP_CALLBACK || data === LEGACY_NOOP_CALLBACK) return true;

  const action = parseCallbackData(data);
  return action?.mode === 'carousel' || action?.mode === 'grid';
}
