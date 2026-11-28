import { describe, expect, it } from 'vitest';

import {
  MAX_INLINE_PHOTO_BYTES,
  selectInlinePhoto,
  type PhotoInfo,
} from '../src/services/inlinePhoto.js';

const MB = 1024 * 1024;
const orig = 'https://pbs.twimg.com/media/A.jpg?name=orig';
const large = 'https://pbs.twimg.com/media/A.jpg?name=large&format=jpg';
const medium = 'https://pbs.twimg.com/media/A.jpg?name=medium&format=jpg';
const small = 'https://pbs.twimg.com/media/A.jpg?name=small&format=jpg';

function info(contentType: string, bytes?: number): PhotoInfo {
  return { contentType, ...(bytes !== undefined ? { bytes } : {}) };
}

describe('selectInlinePhoto', () => {
  it('picks the original JPEG when it fits the inline limit', () => {
    const infos = new Map([
      [orig, info('image/jpeg', 3 * MB)],
      [large, info('image/jpeg', 500 * 1024)],
    ]);

    expect(selectInlinePhoto([orig, large, medium, small], infos)).toBe(orig);
  });

  it('skips a non-JPEG original and picks a JPEG variant', () => {
    const infos = new Map([
      [orig, info('image/png', 2 * MB)],
      [large, info('image/jpeg', 500 * 1024)],
    ]);

    expect(selectInlinePhoto([orig, large, medium, small], infos)).toBe(large);
  });

  it('picks the largest JPEG that fits', () => {
    const infos = new Map([
      [orig, info('image/jpeg', 8 * MB)],
      [large, info('image/jpeg', 4 * MB)],
      [medium, info('image/jpeg', 1 * MB)],
    ]);

    expect(selectInlinePhoto([orig, large, medium, small], infos)).toBe(large);
  });

  it('returns undefined when nothing is known to fit', () => {
    const infos = new Map([
      [orig, info('image/jpeg', 9 * MB)],
      [large, info('image/webp')],
      [medium, info('image/jpeg', 6 * MB)],
    ]);

    expect(selectInlinePhoto([orig, large, medium, small], infos)).toBeUndefined();
  });

  it('uses the 5 MB Telegram inline photo cap', () => {
    expect(MAX_INLINE_PHOTO_BYTES).toBeLessThan(5 * MB);
    expect(MAX_INLINE_PHOTO_BYTES).toBeGreaterThan(4.9 * MB);
  });
});
