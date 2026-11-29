import { VALIDATION_LIMITS, type MusicSourceType } from '../types/chat';

export interface ParsedMediaLink {
  url: string;
  title: string;
  sourceType: Exclude<MusicSourceType, 'none'>;
  youtubeVideoId?: string;
}

export type ParsedMusicCommand =
  | { type: 'play'; rawUrl: string; customTitle?: string }
  | { type: 'play_missing_url' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'skip' }
  | { type: 'stop' }
  | { type: 'help' };

const YOUTUBE_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

export function extractYouTubeVideoId(urlObj: URL): string | undefined {
  const host = urlObj.hostname.toLowerCase().replace(/^www\./, '');

  if (host === 'youtu.be') {
    const id = urlObj.pathname.split('/').filter(Boolean)[0] || '';
    return YOUTUBE_ID_PATTERN.test(id) ? id : undefined;
  }

  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const vParam = urlObj.searchParams.get('v') || '';
    if (YOUTUBE_ID_PATTERN.test(vParam)) {
      return vParam;
    }
    const parts = urlObj.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0])) {
      const candidate = parts[1];
      if (YOUTUBE_ID_PATTERN.test(candidate)) {
        return candidate;
      }
    }
  }

  return undefined;
}

export function normalizeSafeHttpUrl(rawInput: string): URL | null {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > VALIDATION_LIMITS.MEDIA_LINK_MAX_LEN) {
    return null;
  }

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$|\?)/.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return null;
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.href.length > VALIDATION_LIMITS.MEDIA_LINK_MAX_LEN) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseMediaUrl(rawInput: string, customTitle?: string): ParsedMediaLink | null {
  const urlObj = normalizeSafeHttpUrl(rawInput);
  if (!urlObj) return null;

  const cleanTitleInput = (customTitle || '')
    .trim()
    .slice(0, VALIDATION_LIMITS.MEDIA_LINK_TITLE_MAX_LEN);

  const ytId = extractYouTubeVideoId(urlObj);
  if (ytId) {
    return {
      url: urlObj.href,
      title: cleanTitleInput || `مقطع يوتيوب (${ytId})`,
      sourceType: 'youtube',
      youtubeVideoId: ytId,
    };
  }

  const lowerPath = urlObj.pathname.toLowerCase();
  const rawFileName = decodeURIComponent(urlObj.pathname.split('/').filter(Boolean).pop() || '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .trim();

  if (/\.(mp3|wav|ogg|m4a|aac|flac|opus)$/i.test(lowerPath)) {
    return {
      url: urlObj.href,
      title:
        cleanTitleInput ||
        rawFileName.slice(0, VALIDATION_LIMITS.MEDIA_LINK_TITLE_MAX_LEN) ||
        'مقطع صوتي من رابط',
      sourceType: 'audio',
    };
  }

  if (/\.(mp4|webm|mov)$/i.test(lowerPath)) {
    return {
      url: urlObj.href,
      title:
        cleanTitleInput ||
        rawFileName.slice(0, VALIDATION_LIMITS.MEDIA_LINK_TITLE_MAX_LEN) ||
        'فيديو من رابط',
      sourceType: 'video',
    };
  }

  const hostLabel = urlObj.hostname.replace(/^www\./, '');
  return {
    url: urlObj.href,
    title:
      cleanTitleInput ||
      (rawFileName
        ? `${hostLabel} — ${rawFileName}`.slice(0, VALIDATION_LIMITS.MEDIA_LINK_TITLE_MAX_LEN)
        : `رابط وسائط (${hostLabel})`.slice(0, VALIDATION_LIMITS.MEDIA_LINK_TITLE_MAX_LEN)),
    sourceType: 'link',
  };
}

export function parseMusicBotCommand(rawText: string): ParsedMusicCommand | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();

  if (
    lower === '/music' ||
    lower === '!music' ||
    trimmed === '/اوامر' ||
    trimmed === '/أوامر' ||
    trimmed === '!اوامر'
  ) {
    return { type: 'help' };
  }

  if (lower === '/pause' || lower === '!pause' || trimmed === '/ايقاف_مؤقت' || trimmed === 'ايقاف مؤقت') {
    return { type: 'pause' };
  }

  if (
    lower === '/resume' ||
    lower === '!resume' ||
    trimmed === '/استئناف' ||
    trimmed === 'استئناف' ||
    trimmed === '/كمل'
  ) {
    return { type: 'resume' };
  }

  if (
    lower === '/skip' ||
    lower === '!skip' ||
    trimmed === '/تخطي' ||
    trimmed === 'تخطي' ||
    trimmed === '/التالي'
  ) {
    return { type: 'skip' };
  }

  if (
    lower === '/stop' ||
    lower === '!stop' ||
    trimmed === '/ايقاف' ||
    trimmed === '/إيقاف' ||
    trimmed === 'ايقاف البوت'
  ) {
    return { type: 'stop' };
  }

  const playPrefixes = ['/play', '!play', '/p', '!p', '/شغل', '!شغل', 'شغل', '/تشغيل'];
  for (const prefix of playPrefixes) {
    if (lower === prefix) {
      return { type: 'play_missing_url' };
    }
    if (lower.startsWith(`${prefix} `)) {
      const rest = trimmed.slice(prefix.length).trim();
      if (!rest) return { type: 'play_missing_url' };

      const parts = rest.split(/\s+/);
      const rawUrl = parts[0];
      const remaining = parts.slice(1).join(' ').replace(/^\|/, '').trim();
      return {
        type: 'play',
        rawUrl,
        ...(remaining ? { customTitle: remaining } : {}),
      };
    }
  }

  return null;
}
