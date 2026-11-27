/**
 * YouTube Utility Helper
 * URL parsing, Video ID extraction, and metadata preview using YouTube oEmbed API
 */

/**
 * Extracts YouTube Video ID from any URL format or raw ID
 * Supports:
 * - https://www.youtube.com/watch?v=VIDEO_ID
 * - https://m.youtube.com/watch?v=VIDEO_ID
 * - https://youtu.be/VIDEO_ID
 * - https://www.youtube.com/embed/VIDEO_ID
 * - https://www.youtube.com/shorts/VIDEO_ID
 * - https://www.youtube.com/live/VIDEO_ID
 * - Raw 11-character video ID
 * 
 * @param {string} input 
 * @returns {string|null}
 */
export function parseYouTubeVideoId(input) {
  if (!input || typeof input !== 'string') return null;
  const str = input.trim();

  // 1. Direct 11-character alphanumeric/dash/underscore video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(str)) {
    return str;
  }

  // 2. youtu.be/VIDEO_ID
  const youtuBeMatch = str.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i);
  if (youtuBeMatch) return youtuBeMatch[1];

  // 3. youtube.com/watch?v=VIDEO_ID or ?.*&v=VIDEO_ID
  const watchMatch = str.match(/[?&]v=([a-zA-Z0-9_-]{11})/i);
  if (watchMatch) return watchMatch[1];

  // 4. youtube.com/(embed|shorts|live|v)/VIDEO_ID
  const pathMatch = str.match(/(?:embed|shorts|live|v)\/([a-zA-Z0-9_-]{11})/i);
  if (pathMatch) return pathMatch[1];

  return null;
}

/**
 * Fetches YouTube video metadata (title, author, thumbnail) via YouTube oEmbed API
 * Requires no API keys and is official and fast.
 * 
 * @param {string} videoId 
 * @returns {Promise<{ ok: boolean, error?: string, videoId?: string, title?: string, author?: string, authorUrl?: string, thumbnail?: string, url?: string }>}
 */
export async function getYouTubeVideoInfo(videoId) {
  if (!videoId) {
    return { ok: false, error: 'ID do vídeo não informado.' };
  }

  const standardUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(standardUrl)}&format=json`;

  try {
    const response = await fetch(oembedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });

    if (!response.ok) {
      if (response.status === 404) {
        return {
          ok: false,
          error: 'Vídeo do YouTube não encontrado ou não está disponível publicamente (privado ou removido).'
        };
      }
      return {
        ok: false,
        error: `Erro ao consultar o YouTube (HTTP ${response.status}). Verifique o link e tente novamente.`
      };
    }

    const data = await response.json();

    return {
      ok: true,
      videoId,
      title: data.title || `Vídeo do YouTube (${videoId})`,
      author: data.author_name || 'YouTube',
      authorUrl: data.author_url || null,
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      url: standardUrl
    };
  } catch (err) {
    return {
      ok: false,
      error: `Falha ao conectar com o serviço do YouTube: ${err.message}`
    };
  }
}
