import { logger } from '../logger.js';
import type { MediaItem } from '../types.js';
import { TtlCache } from './cache.js';

/** Telegram inline photos must be JPEG and at most 5 MB. */
export const MAX_INLINE_PHOTO_BYTES = 5 * 1024 * 1024 - 1024;

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

export interface PhotoInfo {
  bytes?: number;
  contentType: string;
}

export interface InlinePhotoChoice {
  url: string;
  width: number;
  height: number;
}

const infoCache = new TtlCache<PhotoInfo>({
  ttlMs: 30 * 60_000,
  maxEntries: 500,
});

const inflight = new Map<string, Promise<PhotoInfo | undefined>>();

function withJpegVariant(url: string, name: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== 'pbs.twimg.com') return null;
    parsed.searchParams.set('name', name);
    parsed.searchParams.set('format', 'jpg');
    return parsed.toString();
  } catch {
    return null;
  }
}

function largeJpegUrl(url: string): string {
  return withJpegVariant(url, 'large') ?? url;
}

function photoCandidates(item: MediaItem): string[] {
  const urls = [item.url];
  for (const name of ['orig', 'large', 'medium', 'small']) {
    const candidate = withJpegVariant(item.url, name);
    if (candidate) urls.push(candidate);
  }
  return [...new Set(urls)];
}

/**
 * Picks the first candidate in quality order that is a JPEG small enough for
 * Telegram inline photos.
 */
export function selectInlinePhoto(
  candidates: readonly string[],
  infos: ReadonlyMap<string, PhotoInfo>,
  limitBytes = MAX_INLINE_PHOTO_BYTES,
): string | undefined {
  for (const url of candidates) {
    const info = infos.get(url);
    if (!info || info.bytes === undefined || info.bytes > limitBytes) continue;

    const type = info.contentType.toLowerCase();
    if (type.includes('jpeg') || type.includes('jpg')) return url;
  }
  return undefined;
}

async function probePhotoInfo(url: string): Promise<PhotoInfo | undefined> {
  const cached = infoCache.get(url);
  if (cached) return cached;

  const pending = inflight.get(url);
  if (pending) return pending;

  const task = (async (): Promise<PhotoInfo | undefined> => {
    try {
      const response = await fetch(url, {
        method: 'HEAD',
        headers: {
          referer: 'https://x.com/',
          'user-agent': USER_AGENT,
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(5_000),
      });

      if (!response.ok) return undefined;

      const length = Number(response.headers.get('content-length') ?? '0');
      const info: PhotoInfo = {
        ...(Number.isFinite(length) && length > 0 ? { bytes: length } : {}),
        contentType:
          response.headers.get('content-type')?.split(';')[0]?.trim() ?? '',
      };

      infoCache.set(url, info);
      return info;
    } catch (error) {
      logger.debug('Inline photo size probe failed', {
        url: url.slice(0, 120),
        error,
      });
      return undefined;
    } finally {
      inflight.delete(url);
    }
  })();

  inflight.set(url, task);
  return task;
}

/**
 * Probes original and resized JPEG candidates, then returns the highest
 * quality JPEG Telegram can fetch for an inline photo result.
 */
export async function pickInlinePhoto(
  item: MediaItem,
): Promise<InlinePhotoChoice> {
  const candidates = photoCandidates(item);
  const infos = new Map<string, PhotoInfo>();

  const probes = await Promise.all(
    candidates.map(async (url) => {
      return [url, await probePhotoInfo(url)] as const;
    }),
  );

  for (const [url, info] of probes) {
    if (info) infos.set(url, info);
  }

  const selected =
    selectInlinePhoto(candidates, infos) ?? largeJpegUrl(item.url);

  logger.debug('Selected inline photo variant', {
    url: selected.slice(0, 120),
    bytes: infos.get(selected)?.bytes,
    candidates: candidates.length,
  });

  return {
    url: selected,
    width: item.width,
    height: item.height,
  };
}
