import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';

/**
 * Extracts Google Drive File ID from URL or raw ID
 * @param {string} input 
 * @returns {string|null}
 */
export function parseGoogleDriveFileId(input) {
  if (!input || typeof input !== 'string') return null;
  const str = input.trim();

  // 1. Direct file ID (typically 25-50 characters: letters, numbers, hyphens, underscores)
  if (/^[a-zA-Z0-9_-]{20,55}$/.test(str)) {
    return str;
  }

  // 2. /file/d/<id>
  const fileDMatch = str.match(/\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (fileDMatch) return fileDMatch[1];

  // 3. ?id=<id> or &id=<id>
  const idParamMatch = str.match(/[?&]id=([a-zA-Z0-9_-]+)/i);
  if (idParamMatch) return idParamMatch[1];

  return null;
}

/**
 * Decode common HTML entities from Google Drive page title
 */
function decodeHtmlEntities(str) {
  if (!str) return str;
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x2F;/g, '/');
}

/**
 * Checks Google Drive file accessibility and extracts metadata (title, size, mimeType)
 * @param {string} fileId 
 * @returns {Promise<{ ok: boolean, error?: string, title?: string, size?: number, formattedSize?: string, mimeType?: string }>}
 */
export async function getGoogleDriveFileInfo(fileId) {
  try {
    const viewUrl = `https://drive.google.com/file/d/${fileId}/view`;
    const viewRes = await fetch(viewUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      redirect: 'follow'
    });

    const finalUrl = viewRes.url || '';
    if (finalUrl.includes('accounts.google.com') || viewRes.status === 401 || viewRes.status === 403) {
      return {
        ok: false,
        error: 'O arquivo está privado. No Google Drive, altere o compartilhamento para "Qualquer pessoa com o link".'
      };
    }

    if (viewRes.status === 404) {
      return {
        ok: false,
        error: 'Arquivo não encontrado no Google Drive. Verifique se o link ou ID está correto.'
      };
    }

    const htmlText = await viewRes.text();

    if (htmlText.includes('Página não encontrada') || htmlText.includes('File not found') || htmlText.includes('Page Not Found')) {
      return {
        ok: false,
        error: 'Arquivo não encontrado no Google Drive. Verifique se o link ou ID está correto.'
      };
    }

    if (htmlText.includes('Você precisa de permissão') || htmlText.includes('You need permission') || htmlText.includes('Precisa de acesso')) {
      return {
        ok: false,
        error: 'Acesso negado. No Google Drive, defina o acesso geral como "Qualquer pessoa com o link".'
      };
    }

    // Extract title from HTML
    let extractedTitle = null;
    const titleMatch = htmlText.match(/<title>(.*?) - Google Drive<\/title>/i) || htmlText.match(/<title>(.*?)<\/title>/i);
    if (titleMatch && titleMatch[1]) {
      const rawTitle = titleMatch[1].trim();
      if (!rawTitle.toLowerCase().includes('google drive') && !rawTitle.toLowerCase().includes('página não encontrada')) {
        extractedTitle = decodeHtmlEntities(rawTitle);
      }
    }

    // Try to get headers from direct download URL to check size and content type
    let size = 0;
    let mimeType = 'video/mp4';

    try {
      const directUrl = `https://drive.usercontent.google.com/download?id=${fileId}&export=download&confirm=t`;
      const headRes = await fetch(directUrl, {
        method: 'HEAD',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        redirect: 'follow'
      });

      const cl = headRes.headers.get('content-length');
      if (cl) size = parseInt(cl, 10);

      const ct = headRes.headers.get('content-type');
      if (ct && !ct.includes('text/html')) {
        mimeType = ct;
      }

      // Check Content-Disposition for filename
      const cd = headRes.headers.get('content-disposition');
      if (cd && !extractedTitle) {
        const fnMatch = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
        if (fnMatch && fnMatch[1]) {
          extractedTitle = decodeURIComponent(fnMatch[1]);
        }
      }
    } catch (e) {
      // Direct HEAD may fail or return 404 for huge files, viewUrl info is sufficient
    }

    return {
      ok: true,
      fileId,
      title: extractedTitle || `Google Drive - ${fileId}`,
      size,
      mimeType
    };
  } catch (err) {
    console.error('Erro ao verificar arquivo Google Drive:', err);
    return {
      ok: false,
      error: `Falha ao conectar ao Google Drive: ${err.message}`
    };
  }
}

/**
 * Resolves a direct Google Drive response stream supporting HTTP 206 (Ranges)
 * @param {string} fileId 
 * @param {string} [rangeHeader] 
 * @param {AbortSignal} [signal] 
 * @returns {Promise<Response>}
 */
export async function getGoogleDriveStreamResponse(fileId, rangeHeader, signal) {
  const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

  // Strategy 1: Usercontent download with confirm=t
  const usercontentUrl = `https://drive.usercontent.google.com/download?id=${fileId}&export=download&confirm=t`;
  const fetchHeaders = {
    'User-Agent': userAgent
  };
  if (rangeHeader) {
    fetchHeaders['Range'] = rangeHeader;
  }

  let res = null;
  try {
    res = await fetch(usercontentUrl, {
      headers: fetchHeaders,
      redirect: 'follow',
      signal
    });
  } catch (netErr) {
    // Fallback URL if usercontent fails DNS or connect
    const fallbackUrl = `https://drive.google.com/uc?id=${fileId}&export=download&confirm=t`;
    res = await fetch(fallbackUrl, {
      headers: fetchHeaders,
      redirect: 'follow',
      signal
    });
  }

  const contentType = res.headers.get('content-type') || '';

  // If response is not HTML, Google Drive gave us the direct binary stream!
  if (!contentType.includes('text/html') && (res.status === 200 || res.status === 206)) {
    return res;
  }

  // Strategy 2: If HTML was returned, check for virus scan confirmation token or cookies
  const html = await res.text();

  // Extract cookies
  let cookies = [];
  if (typeof res.headers.getSetCookie === 'function') {
    cookies = res.headers.getSetCookie();
  } else {
    const rawCookie = res.headers.get('set-cookie');
    if (rawCookie) cookies = [rawCookie];
  }
  const cookieHeader = cookies.map(c => c.split(';')[0]).join('; ');

  // Look for confirm token in form or links
  let confirmToken = 't';
  let uuid = '';

  const confirmMatch = html.match(/name="confirm"\s+value="([^"]+)"/i) || html.match(/[?&]confirm=([a-zA-Z0-9_-]+)/i);
  if (confirmMatch) {
    confirmToken = confirmMatch[1];
  }

  const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/i) || html.match(/[?&]uuid=([a-zA-Z0-9_-]+)/i);
  if (uuidMatch) {
    uuid = uuidMatch[1];
  }

  // Build confirmed URL
  let confirmedUrl = `https://drive.usercontent.google.com/download?id=${fileId}&export=download&confirm=${confirmToken}`;
  if (uuid) {
    confirmedUrl += `&uuid=${uuid}`;
  }

  const retryHeaders = {
    'User-Agent': userAgent,
    'Cookie': cookieHeader
  };
  if (rangeHeader) {
    retryHeaders['Range'] = rangeHeader;
  }

  res = await fetch(confirmedUrl, {
    headers: retryHeaders,
    redirect: 'follow',
    signal
  });

  return res;
}

/**
 * Downloads a Google Drive file to destinationPath with progress reporting
 * @param {string} fileId 
 * @param {string} destinationPath 
 * @param {(progress: { bytesDownloaded: number, totalBytes: number, percent: number }) => void} [onProgress] 
 * @param {AbortSignal} [signal] 
 */
export async function downloadGoogleDriveFile(fileId, destinationPath, onProgress, signal) {
  const res = await getGoogleDriveStreamResponse(fileId, null, signal);

  if (!res.ok) {
    throw new Error(`Google Drive retornou status ${res.status}: ${res.statusText}`);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    throw new Error('Não foi possível obter o fluxo de vídeo do Google Drive (o arquivo pode estar inacessível ou protegido).');
  }

  const contentLengthHeader = res.headers.get('content-length');
  const totalBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : 0;
  let bytesDownloaded = 0;

  const tempPath = `${destinationPath}.downloading`;
  const fileWriteStream = fs.createWriteStream(tempPath);

  const nodeReadable = Readable.fromWeb(res.body);

  nodeReadable.on('data', (chunk) => {
    bytesDownloaded += chunk.length;
    if (onProgress) {
      const percent = totalBytes > 0 ? Math.min(100, Math.round((bytesDownloaded / totalBytes) * 100)) : 0;
      onProgress({ bytesDownloaded, totalBytes, percent });
    }
  });

  try {
    await pipeline(nodeReadable, fileWriteStream);
    // Rename temp file to final destination
    if (fs.existsSync(tempPath)) {
      await fs.promises.rename(tempPath, destinationPath);
    }
  } catch (err) {
    if (fs.existsSync(tempPath)) {
      try { await fs.promises.unlink(tempPath); } catch (e) {}
    }
    throw err;
  }
}
