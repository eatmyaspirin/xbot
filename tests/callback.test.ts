import { describe, expect, it } from 'vitest';

import {
  buildCallbackData,
  LEGACY_NOOP_CALLBACK,
  NOOP_CALLBACK,
} from '../src/ui/carousel.js';
import { isCarouselControl } from '../src/utils/callback.js';

describe('isCarouselControl', () => {
  it('allows prev/next, grid/carousel and hide-text controls', () => {
    expect(isCarouselControl(buildCallbackData('carousel', '123', 2, false))).toBe(true);
    expect(isCarouselControl(buildCallbackData('grid', '123', 0, true))).toBe(true);
    expect(isCarouselControl(NOOP_CALLBACK)).toBe(true);
    expect(isCarouselControl('car:1234567890:1')).toBe(true);
    expect(isCarouselControl(LEGACY_NOOP_CALLBACK)).toBe(true);
  });

  it('keeps album and download restricted', () => {
    expect(isCarouselControl(buildCallbackData('album', '123', 0, true))).toBe(false);
    expect(isCarouselControl(buildCallbackData('download', '123', 0, true))).toBe(false);
  });

  it('rejects missing or unknown callback data', () => {
    expect(isCarouselControl(undefined)).toBe(false);
    expect(isCarouselControl('')).toBe(false);
    expect(isCarouselControl('unknown:data')).toBe(false);
  });
});
