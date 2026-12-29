export const MAX_PAULA_AVATAR_VIDEO_COUNT = 10;

function normalizeHttpsUrl(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 4096) return null;

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getPaulaAvatarVideoUrls(settings) {
  const configured = Array.isArray(settings?.paula_avatar_video_urls)
    ? settings.paula_avatar_video_urls
    : [];
  const legacy = settings?.paula_avatar_video_url;
  const urls = [];

  for (const candidate of [...configured, legacy]) {
    const normalized = normalizeHttpsUrl(candidate);
    if (normalized && !urls.includes(normalized)) urls.push(normalized);
    if (urls.length === MAX_PAULA_AVATAR_VIDEO_COUNT) break;
  }

  return urls;
}

export function addPaulaAvatarVideoUrls(settings, incomingUrls) {
  if (!Array.isArray(incomingUrls) || incomingUrls.length === 0) {
    throw new TypeError('At least one video URL is required.');
  }

  const existing = getPaulaAvatarVideoUrls(settings);
  const incoming = incomingUrls.map((candidate) => {
    const normalized = normalizeHttpsUrl(candidate);
    if (!normalized) throw new TypeError('Every avatar video URL must be a valid HTTPS URL.');
    return normalized;
  });

  const next = [...existing];
  for (const url of incoming) {
    if (!next.includes(url)) next.push(url);
  }

  if (next.length > MAX_PAULA_AVATAR_VIDEO_COUNT) {
    throw new RangeError(`At most ${MAX_PAULA_AVATAR_VIDEO_COUNT} avatar videos can be stored.`);
  }

  return {
    ...(settings && typeof settings === 'object' ? settings : {}),
    paula_avatar_video_urls: next,
    paula_avatar_video_url: next[0] || '',
  };
}

export function removePaulaAvatarVideoUrl(settings, targetUrl) {
  const normalizedTarget = normalizeHttpsUrl(targetUrl);
  if (!normalizedTarget) throw new TypeError('A valid HTTPS video URL is required.');

  const next = getPaulaAvatarVideoUrls(settings).filter((url) => url !== normalizedTarget);
  return {
    ...(settings && typeof settings === 'object' ? settings : {}),
    paula_avatar_video_urls: next,
    paula_avatar_video_url: next[0] || '',
  };
}
