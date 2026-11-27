import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { spawn } from 'child_process';
import { config } from '../config/config.js';
import {
  parseGoogleDriveFileId,
  getGoogleDriveFileInfo,
  getGoogleDriveStreamResponse,
  downloadGoogleDriveFile
} from '../utils/googleDrive.js';
import { torrentManager } from '../utils/torrentManager.js';
import {
  parseYouTubeVideoId,
  getYouTubeVideoInfo
} from '../utils/youtube.js';

// Helper to format bytes to human-readable size
const formatBytes = (bytes, decimals = 2) => {
  if (!bytes || bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

// Map of active background Google Drive downloads
export const activeDownloads = new Map();

/**
 * Starts background download of Google Drive file
 */
export async function startBackgroundDownload(fileId, customTitle) {
  const videoId = `gdrive_${fileId}`;
  const finalFilename = `${videoId}.mp4`;
  const destPath = path.join(config.uploadDir, finalFilename);
  const metaPath = path.join(config.uploadDir, `${finalFilename}.meta.json`);
  const oldMarkerPath = path.join(config.uploadDir, `${videoId}.gdrive`);
  const oldMetaPath = path.join(config.uploadDir, `${videoId}.gdrive.meta.json`);

  if (activeDownloads.has(fileId) && activeDownloads.get(fileId).status === 'downloading') {
    return;
  }

  activeDownloads.set(fileId, {
    videoId,
    fileId,
    status: 'downloading',
    percent: 0,
    bytesDownloaded: 0,
    totalBytes: 0,
    title: customTitle || videoId
  });

  try {
    let title = customTitle;
    if (!title && fs.existsSync(oldMetaPath)) {
      try {
        const oldMeta = JSON.parse(await fs.promises.readFile(oldMetaPath, 'utf-8'));
        title = oldMeta.title;
      } catch (e) {}
    }

    await downloadGoogleDriveFile(fileId, destPath, (prog) => {
      activeDownloads.set(fileId, {
        videoId,
        fileId,
        status: 'downloading',
        percent: prog.percent,
        bytesDownloaded: prog.bytesDownloaded,
        totalBytes: prog.totalBytes,
        formattedLoaded: formatBytes(prog.bytesDownloaded),
        formattedTotal: formatBytes(prog.totalBytes),
        title: title || videoId
      });
    });

    const stats = await fs.promises.stat(destPath);
    const metadata = {
      id: videoId,
      type: 'gdrive',
      fileId,
      filename: finalFilename,
      title: title || `Google Drive - ${fileId}`,
      mimeType: 'video/mp4',
      size: stats.size,
      formattedSize: formatBytes(stats.size),
      createdAt: new Date().toISOString(),
      isDownloaded: true
    };

    await fs.promises.writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf-8');

    if (fs.existsSync(oldMarkerPath)) {
      try { await fs.promises.unlink(oldMarkerPath); } catch (e) {}
    }
    if (fs.existsSync(oldMetaPath)) {
      try { await fs.promises.unlink(oldMetaPath); } catch (e) {}
    }

    activeDownloads.set(fileId, {
      videoId,
      fileId,
      status: 'completed',
      percent: 100,
      bytesDownloaded: stats.size,
      totalBytes: stats.size,
      formattedLoaded: formatBytes(stats.size),
      formattedTotal: formatBytes(stats.size),
      title: metadata.title
    });
  } catch (err) {
    console.error(`Erro no download do Google Drive (${fileId}):`, err);
    activeDownloads.set(fileId, {
      videoId,
      fileId,
      status: 'error',
      error: err.message
    });
  }
}

// Get all available videos (local files, Google Drive links, and ephemeral Torrents)
export const listVideos = async (req, res) => {
  try {
    if (!fs.existsSync(config.uploadDir)) {
      return res.json([]);
    }

    const files = await fs.promises.readdir(config.uploadDir);
    const relevantFiles = files.filter(f => !f.endsWith('.downloading') && !f.startsWith('.'));

    const videoList = [];
    const seenIds = new Set();

    for (const filename of relevantFiles) {
      const filePath = path.join(config.uploadDir, filename);

      // Handle Torrent metadata pointers
      if (filename.startsWith('torrent_') && filename.endsWith('.torrent.meta.json')) {
        try {
          const raw = await fs.promises.readFile(filePath, 'utf-8');
          const meta = JSON.parse(raw);
          const videoId = meta.id || filename.replace(/\.torrent\.meta\.json$/, '');
          if (!seenIds.has(videoId)) {
            seenIds.add(videoId);
            const unsupportedAudioPattern = /\b(ddp\w*|eac-?3|e-?ac-?3|ac-?3|dts\w*|truehd)\b/i;
            const needsAudioTranscode = meta.needsAudioTranscode || unsupportedAudioPattern.test((meta.name || '') + ' ' + (meta.title || ''));
            videoList.push({
              id: videoId,
              type: 'torrent',
              infoHash: meta.infoHash,
              title: meta.title,
              name: meta.name,
              size: meta.size || 0,
              formattedSize: `${formatBytes(meta.size)} (RAM)`,
              createdAt: meta.createdAt || new Date().toISOString(),
              mimeType: meta.mimeType || 'video/mp4',
              audioCodec: meta.audioCodec || (needsAudioTranscode ? 'eac3' : 'aac'),
              needsAudioTranscode
            });
          }
        } catch (e) {
          console.warn(`Erro ao ler metadata de torrent ${filename}:`, e.message);
        }
        continue;
      }

      // Handle YouTube metadata pointers
      if (filename.startsWith('youtube_') && filename.endsWith('.youtube.meta.json')) {
        try {
          const raw = await fs.promises.readFile(filePath, 'utf-8');
          const meta = JSON.parse(raw);
          const videoId = meta.id || filename.replace(/\.youtube\.meta\.json$/, '');
          if (!seenIds.has(videoId)) {
            seenIds.add(videoId);
            videoList.push({
              id: videoId,
              type: 'youtube',
              youtubeId: meta.youtubeId,
              title: meta.title,
              author: meta.author || 'YouTube',
              thumbnail: meta.thumbnail || `https://i.ytimg.com/vi/${meta.youtubeId}/hqdefault.jpg`,
              size: 0,
              formattedSize: 'YouTube (Online)',
              createdAt: meta.createdAt || new Date().toISOString(),
              url: meta.url || `https://www.youtube.com/watch?v=${meta.youtubeId}`
            });
          }
        } catch (e) {
          console.warn(`Erro ao ler metadata de YouTube ${filename}:`, e.message);
        }
        continue;
      }

      // Ignore other pointer or metadata files
      if (filename.endsWith('.youtube')) continue;
      if (filename.endsWith('.meta.json')) continue;

      const metaPath = path.join(config.uploadDir, `${filename}.meta.json`);

      let meta = {};
      if (fs.existsSync(metaPath)) {
        try {
          const rawMeta = await fs.promises.readFile(metaPath, 'utf-8');
          meta = JSON.parse(rawMeta);
        } catch (e) {
          console.warn(`Erro ao ler metadata de ${filename}:`, e.message);
        }
      }

      try {
        const stats = await fs.promises.stat(filePath);
        if (!stats.isFile()) continue;

        // Google Drive item
        if (filename.endsWith('.gdrive') || meta.type === 'gdrive' || filename.startsWith('gdrive_')) {
          const fileId = meta.fileId || parseGoogleDriveFileId(filename);
          const videoId = meta.id || `gdrive_${fileId}`;

          if (seenIds.has(videoId)) continue;
          seenIds.add(videoId);

          const localMp4Path = path.join(config.uploadDir, `${videoId}.mp4`);
          const hasLocalMp4 = fs.existsSync(localMp4Path);
          let realSize = meta.size || 0;
          if (hasLocalMp4) {
            try {
              const mp4Stats = await fs.promises.stat(localMp4Path);
              realSize = mp4Stats.size;
            } catch (e) {}
          }

          const isDownloaded = meta.isDownloaded || hasLocalMp4;

          videoList.push({
            id: videoId,
            type: 'gdrive',
            fileId,
            title: meta.title || meta.originalName || `Google Drive - ${fileId}`,
            filename: hasLocalMp4 ? `${videoId}.mp4` : filename,
            size: realSize,
            formattedSize: isDownloaded ? formatBytes(realSize) : 'Google Drive (Nuvem)',
            createdAt: meta.createdAt || stats.birthtime,
            mimeType: meta.mimeType || 'video/mp4',
            isDownloaded
          });
        } else {
          // Standard local video file
          const videoId = filename;
          if (seenIds.has(videoId)) continue;
          seenIds.add(videoId);

          videoList.push({
            id: filename,
            type: 'local',
            title: meta.title || meta.originalName || filename,
            filename,
            size: stats.size,
            formattedSize: formatBytes(stats.size),
            createdAt: meta.createdAt || stats.birthtime,
            mimeType: meta.mimeType || 'video/mp4'
          });
        }
      } catch (err) {
        // file might be in process of deletion/upload
      }
    }

    // Sort newest first
    videoList.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json(videoList);
  } catch (error) {
    console.error('Erro ao listar vídeos:', error);
    res.status(500).json({ error: 'Erro ao listar os vídeos.' });
  }
};

// Handle standard local video upload
export const uploadVideo = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Nenhum arquivo de vídeo foi enviado.' });
    }

    const file = req.file;
    const title = req.body.title?.trim() || file.originalname;

    const metadata = {
      id: file.filename,
      type: 'local',
      originalName: file.originalname,
      title,
      mimeType: file.mimetype,
      size: file.size,
      createdAt: new Date().toISOString()
    };

    const metaPath = path.join(config.uploadDir, `${file.filename}.meta.json`);
    await fs.promises.writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf-8');

    res.status(201).json({
      message: 'Vídeo enviado com sucesso!',
      video: {
        ...metadata,
        filename: file.filename,
        formattedSize: formatBytes(file.size)
      }
    });
  } catch (error) {
    console.error('Erro no upload de vídeo:', error);
    res.status(500).json({ error: 'Falha ao processar o upload do vídeo.' });
  }
};

// Preview Google Drive URL
export const previewGoogleDrive = async (req, res) => {
  try {
    const { url } = req.body;
    if (!url) {
      return res.status(400).json({ error: 'URL do Google Drive é obrigatória.' });
    }

    const fileId = parseGoogleDriveFileId(url);
    if (!fileId) {
      return res.status(400).json({ error: 'Link do Google Drive inválido. Cole uma URL completa ou ID de arquivo.' });
    }

    const info = await getGoogleDriveFileInfo(fileId);
    if (!info.ok) {
      return res.status(400).json({ error: info.error });
    }

    res.json({
      success: true,
      fileId,
      title: info.title,
      size: info.size,
      formattedSize: info.size ? formatBytes(info.size) : 'Nuvem (Tamanho sob demanda)',
      mimeType: info.mimeType
    });
  } catch (err) {
    console.error('Erro ao verificar link do Google Drive:', err);
    res.status(500).json({ error: 'Falha ao consultar informações no Google Drive.' });
  }
};

// Add Google Drive video to library
export const addGoogleDrive = async (req, res) => {
  try {
    const { url, title, downloadToServer } = req.body;
    if (!url) {
      return res.status(400).json({ error: 'URL do Google Drive é obrigatória.' });
    }

    const fileId = parseGoogleDriveFileId(url);
    if (!fileId) {
      return res.status(400).json({ error: 'Link do Google Drive inválido.' });
    }

    const info = await getGoogleDriveFileInfo(fileId);
    let videoTitle = title?.trim();

    if (!info.ok) {
      if (!videoTitle) {
        return res.status(400).json({ error: info.error });
      }
      if (info.error && info.error.includes('privado')) {
        return res.status(400).json({ error: info.error });
      }
    }

    videoTitle = videoTitle || info.title || `Google Drive - ${fileId}`;
    const videoId = `gdrive_${fileId}`;

    const metadata = {
      id: videoId,
      type: 'gdrive',
      fileId,
      originalUrl: url,
      title: videoTitle,
      mimeType: info.mimeType || 'video/mp4',
      size: info.size || 0,
      createdAt: new Date().toISOString(),
      isDownloaded: false
    };

    const markerPath = path.join(config.uploadDir, `${videoId}.gdrive`);
    const metaPath = path.join(config.uploadDir, `${videoId}.gdrive.meta.json`);

    await fs.promises.writeFile(markerPath, JSON.stringify({ fileId, url }), 'utf-8');
    await fs.promises.writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf-8');

    if (downloadToServer) {
      startBackgroundDownload(fileId, videoTitle);
    }

    res.status(201).json({
      message: downloadToServer ? 'Link adicionado e download iniciado no servidor!' : 'Link do Google Drive adicionado com sucesso!',
      video: {
        ...metadata,
        formattedSize: 'Google Drive (Nuvem)'
      }
    });
  } catch (err) {
    console.error('Erro ao adicionar vídeo do Google Drive:', err);
    res.status(500).json({ error: 'Falha ao salvar link do Google Drive.' });
  }
};

// Trigger background download of existing Google Drive video
export const downloadGoogleDrive = async (req, res) => {
  try {
    const { id } = req.params;
    const cleanId = id.replace(/\.(mp4|gdrive)$/, '');
    const fileId = parseGoogleDriveFileId(cleanId.replace(/^gdrive_/, ''));
    if (!fileId) {
      return res.status(400).json({ error: 'ID do Google Drive inválido.' });
    }

    startBackgroundDownload(fileId);
    res.json({ message: 'Download iniciado no servidor.', fileId });
  } catch (err) {
    console.error('Erro ao iniciar download:', err);
    res.status(500).json({ error: 'Falha ao iniciar download no servidor.' });
  }
};

// Check Google Drive download progress status
export const getDownloadStatus = (req, res) => {
  const statusObj = Object.fromEntries(activeDownloads);
  res.json(statusObj);
};

/* ==========================================================================
   YouTube Integration (Official IFrame & Online Sync)
   ========================================================================== */

/**
 * Preview YouTube video metadata without saving
 */
export const previewYouTube = async (req, res) => {
  try {
    const { url } = req.body;
    if (!url) {
      return res.status(400).json({ error: 'URL ou ID do vídeo do YouTube é obrigatório.' });
    }

    const videoId = parseYouTubeVideoId(url);
    if (!videoId) {
      return res.status(400).json({ error: 'Link do YouTube inválido. Cole uma URL válida do YouTube ou ID do vídeo.' });
    }

    const info = await getYouTubeVideoInfo(videoId);
    if (!info.ok) {
      return res.status(400).json({ error: info.error });
    }

    res.json({
      success: true,
      videoId: info.videoId,
      title: info.title,
      author: info.author,
      authorUrl: info.authorUrl,
      thumbnail: info.thumbnail,
      url: info.url
    });
  } catch (err) {
    console.error('Erro ao verificar vídeo do YouTube:', err);
    res.status(500).json({ error: 'Falha ao consultar informações no YouTube.' });
  }
};

/**
 * Add YouTube video to library
 */
export const addYouTube = async (req, res) => {
  try {
    const { url, title } = req.body;
    if (!url) {
      return res.status(400).json({ error: 'URL ou ID do vídeo do YouTube é obrigatório.' });
    }

    const videoId = parseYouTubeVideoId(url);
    if (!videoId) {
      return res.status(400).json({ error: 'Link do YouTube inválido.' });
    }

    const info = await getYouTubeVideoInfo(videoId);
    let videoTitle = title?.trim();

    if (!info.ok) {
      if (!videoTitle) {
        return res.status(400).json({ error: info.error });
      }
    }

    videoTitle = videoTitle || info.title || `YouTube - ${videoId}`;
    const fullId = `youtube_${videoId}`;

    const metadata = {
      id: fullId,
      type: 'youtube',
      youtubeId: videoId,
      title: videoTitle,
      author: info.author || 'YouTube',
      thumbnail: info.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      url: info.url || `https://www.youtube.com/watch?v=${videoId}`,
      createdAt: new Date().toISOString()
    };

    const markerPath = path.join(config.uploadDir, `${fullId}.youtube`);
    const metaPath = path.join(config.uploadDir, `${fullId}.youtube.meta.json`);

    await fs.promises.writeFile(markerPath, JSON.stringify({ videoId, url: metadata.url }), 'utf-8');
    await fs.promises.writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf-8');

    res.status(201).json({
      message: 'Vídeo do YouTube adicionado com sucesso!',
      video: {
        ...metadata,
        formattedSize: 'YouTube (Online)'
      }
    });
  } catch (err) {
    console.error('Erro ao adicionar vídeo do YouTube:', err);
    res.status(500).json({ error: 'Falha ao salvar vídeo do YouTube.' });
  }
};

/* ==========================================================================
   Torrent & Magnet Integration (100% Ephemeral In-Memory Streaming)
   ========================================================================== */

/**
 * Preview Torrent metadata (from magnet or .torrent file) without saving
 */
export const previewTorrent = async (req, res) => {
  try {
    let input = null;

    if (req.file) {
      input = req.file.buffer;
    } else if (req.body.magnet) {
      input = req.body.magnet.trim();
    }

    if (!input) {
      return res.status(400).json({ error: 'Link Magnet ou arquivo .torrent é obrigatório.' });
    }

    const info = await torrentManager.addTorrent(input, {
      title: req.body.title?.trim(),
      timeoutMs: 20000
    });

    res.json({
      success: true,
      infoHash: info.infoHash,
      title: info.title,
      name: info.name,
      size: info.size,
      formattedSize: formatBytes(info.size),
      numPeers: info.numPeers,
      magnetUri: info.magnetUri
    });
  } catch (err) {
    console.error('Erro ao pré-visualizar torrent:', err);
    res.status(400).json({ error: err.message || 'Falha ao buscar metadados do torrent.' });
  }
};

/**
 * Add Torrent for ephemeral in-memory streaming
 */
export const addTorrent = async (req, res) => {
  try {
    let input = null;

    if (req.file) {
      input = req.file.buffer;
    } else if (req.body.magnet) {
      input = req.body.magnet.trim();
    }

    if (!input) {
      return res.status(400).json({ error: 'Link Magnet ou arquivo .torrent é obrigatório.' });
    }

    const userTitle = req.body.title?.trim();
    const info = await torrentManager.addTorrent(input, {
      title: userTitle,
      timeoutMs: 25000
    });

    const videoId = `torrent_${info.infoHash}`;
    const videoTitle = userTitle || info.title || info.name;

    const metadata = {
      id: videoId,
      type: 'torrent',
      infoHash: info.infoHash,
      title: videoTitle,
      name: info.name,
      magnet: info.magnetUri,
      size: info.size,
      formattedSize: `${formatBytes(info.size)} (RAM)`,
      mimeType: info.mimeType,
      audioCodec: info.audioCodec || 'aac',
      needsAudioTranscode: !!info.needsAudioTranscode,
      createdAt: new Date().toISOString()
    };

    // Save only a tiny pointer file (200 bytes) - NO VIDEO DATA IS SAVED TO DISK
    const metaPath = path.join(config.uploadDir, `${videoId}.torrent.meta.json`);
    await fs.promises.writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf-8');

    res.status(201).json({
      message: 'Torrent adicionado com sucesso! Transmissão 100% efêmera em RAM.',
      video: metadata
    });
  } catch (err) {
    console.error('Erro ao adicionar torrent:', err);
    res.status(400).json({ error: err.message || 'Falha ao adicionar torrent para transmissão.' });
  }
};

/**
 * Get live stats for an active torrent (peers, speed, buffer progress)
 */
export const getTorrentLiveStats = (req, res) => {
  const { infoHash } = req.params;
  const cleanHash = infoHash.replace(/^torrent_/, '');
  const stats = torrentManager.getTorrentStats(cleanHash);
  if (!stats) {
    return res.status(404).json({ error: 'Torrent não ativo na memória.' });
  }
  res.json(stats);
};

// Stream video with HTTP 206 Partial Content support
export const streamVideo = async (req, res) => {
  const { id } = req.params;
  const safeFilename = path.basename(id);

  // 1. Torrent In-Memory Stream
  if (safeFilename.startsWith('torrent_')) {
    const cleanId = safeFilename.replace(/^torrent_/, '').replace(/\.(mp4|webm|mkv|torrent)$/, '');
    const metaPath = path.join(config.uploadDir, `torrent_${cleanId}.torrent.meta.json`);

    let meta = null;
    let fallbackMagnet = null;
    if (fs.existsSync(metaPath)) {
      try {
        meta = JSON.parse(await fs.promises.readFile(metaPath, 'utf-8'));
        fallbackMagnet = meta.magnet;
      } catch (e) {}
    }

    // Check if audio codec is unsupported by browsers (DDP5.1, EAC3, AC3, DTS)
    const unsupportedAudioPattern = /\b(ddp\w*|eac-?3|e-?ac-?3|ac-?3|dts\w*|truehd)\b/i;
    const isUnsupportedAudio = meta?.needsAudioTranscode || meta?.audioCodec === 'eac3' || unsupportedAudioPattern.test((meta?.name || '') + ' ' + (meta?.title || ''));
    const forceTranscode = req.query.transcode === 'audio' || req.query.transcode === '1';
    const shouldTranscodeAudio = forceTranscode || isUnsupportedAudio;

    if (shouldTranscodeAudio) {
      try {
        const data = await torrentManager.getOrRestoreTorrent(cleanId, fallbackMagnet);
        if (!data || !data.videoFile) {
          throw new Error('Arquivo de vídeo do torrent não encontrado ou metadados ainda não prontos.');
        }

        const file = data.videoFile;
        const startTime = parseFloat(req.query.startTime || req.query.t || 0);

        const ffmpegArgs = ['-v', 'error'];
        if (startTime > 0) {
          ffmpegArgs.push('-ss', String(startTime));
        }

        ffmpegArgs.push(
          '-i', 'pipe:0',
          '-map', '0:v:0',
          '-map', '0:a:0?',
          '-c:v', 'copy',
          '-c:a', 'aac',
          '-ac', '2',
          '-b:a', '192k',
          '-f', 'matroska',
          'pipe:1'
        );

        const ffmpeg = spawn('ffmpeg', ffmpegArgs);
        const readStream = file.createReadStream();

        readStream.on('error', (err) => {
          console.warn('Torrent read stream warning during audio transcode:', err.message);
          try { ffmpeg.kill('SIGKILL'); } catch (e) {}
        });

        ffmpeg.on('error', (err) => {
          console.error('FFmpeg transcode error:', err.message);
          if (!res.headersSent) res.status(500).end();
        });

        req.on('close', () => {
          try { readStream.destroy(); } catch (e) {}
          try { ffmpeg.kill('SIGKILL'); } catch (e) {}
        });

        readStream.pipe(ffmpeg.stdin);

        res.writeHead(200, {
          'Content-Type': 'video/x-matroska',
          'Transfer-Encoding': 'chunked',
          'Accept-Ranges': 'none',
          'X-Transcode-Audio': 'aac'
        });

        ffmpeg.stdout.pipe(res);
        return;
      } catch (err) {
        console.error('Erro na transcodificação de áudio do torrent:', err);
        if (!res.headersSent) {
          res.status(500).json({ error: `Erro na transmissão do torrent: ${err.message}` });
        }
        return;
      }
    }

    try {
      const streamObj = await torrentManager.createStream(cleanId, req.headers.range, fallbackMagnet);

      if (streamObj.status === 416) {
        res.status(416).set(streamObj.headers);
        return res.end();
      }

      req.on('close', () => {
        if (streamObj.stream && typeof streamObj.stream.destroy === 'function') {
          streamObj.stream.destroy();
        }
      });

      if (streamObj.stream && typeof streamObj.stream.on === 'function') {
        streamObj.stream.on('error', (err) => {
          console.warn('Torrent read stream warning:', err.message);
          if (!res.headersSent) res.status(500).end();
        });
      }

      res.writeHead(streamObj.status, streamObj.headers);
      streamObj.stream.pipe(res);
      return;
    } catch (err) {
      console.error('Erro ao transmitir torrent em RAM:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: `Erro na transmissão do torrent: ${err.message}` });
      }
      return;
    }
  }

  // 2. Google Drive Stream
  if (safeFilename.startsWith('gdrive_') || safeFilename.endsWith('.gdrive')) {
    const cleanId = safeFilename.replace(/\.(mp4|gdrive)$/, '');
    const fileId = parseGoogleDriveFileId(cleanId.replace(/^gdrive_/, ''));

    const localMp4Path = path.join(config.uploadDir, `${cleanId}.mp4`);
    if (fs.existsSync(localMp4Path)) {
      return streamLocalFile(localMp4Path, req, res);
    }

    if (!fileId) {
      return res.status(404).json({ error: 'Vídeo do Google Drive não encontrado.' });
    }

    const abortController = new AbortController();
    let webStream = null;
    req.on('close', () => {
      try { abortController.abort(); } catch (e) {}
      if (webStream && typeof webStream.destroy === 'function') {
        try { webStream.destroy(); } catch (e) {}
      }
    });

    try {
      const gdriveRes = await getGoogleDriveStreamResponse(fileId, req.headers.range, abortController.signal);

      if (!gdriveRes.ok && gdriveRes.status !== 206) {
        return res.status(gdriveRes.status).json({
          error: `Erro ao obter fluxo do Google Drive (HTTP ${gdriveRes.status}).`
        });
      }

      const headers = {
        'Content-Type': gdriveRes.headers.get('content-type') || 'video/mp4',
        'Accept-Ranges': 'bytes'
      };

      const cl = gdriveRes.headers.get('content-length');
      if (cl) headers['Content-Length'] = cl;

      const cr = gdriveRes.headers.get('content-range');
      if (cr) headers['Content-Range'] = cr;

      res.writeHead(gdriveRes.status, headers);
      webStream = Readable.fromWeb(gdriveRes.body);
      webStream.on('error', (err) => {
        if (err.name === 'AbortError' || err.code === 'ECONNRESET' || err.message?.includes('aborted')) return;
        console.warn('GDrive stream warning:', err.message);
      });
      webStream.pipe(res);
      return;
    } catch (err) {
      if (err.name === 'AbortError' || err.message?.includes('aborted')) return;
      console.error('Erro no proxy de streaming do Google Drive:', err.message, err.cause || '');
      if (!res.headersSent) {
        res.status(500).json({ error: 'Erro durante streaming do Google Drive: ' + err.message });
      }
      return;
    }
  }

  // 3. Standard local file streaming
  const filePath = path.join(config.uploadDir, safeFilename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Vídeo não encontrado.' });
  }

  return streamLocalFile(filePath, req, res);
};

// Helper to stream local files with HTTP 206
async function streamLocalFile(filePath, req, res) {
  try {
    const stats = await fs.promises.stat(filePath);
    const fileSize = stats.size;
    const range = req.headers.range;

    const ext = path.extname(filePath).toLowerCase();
    const contentTypeMap = {
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.ogg': 'video/ogg',
      '.mov': 'video/quicktime',
      '.mkv': 'video/x-matroska'
    };
    const contentType = contentTypeMap[ext] || 'video/mp4';

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

      if (start >= fileSize || end >= fileSize) {
        res.status(416).set({
          'Content-Range': `bytes */${fileSize}`
        });
        return res.end();
      }

      const chunkSize = end - start + 1;
      const fileStream = fs.createReadStream(filePath, { start, end });

      const headers = {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType
      };

      res.writeHead(206, headers);
      fileStream.pipe(res);
    } else {
      const headers = {
        'Content-Length': fileSize,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes'
      };

      res.writeHead(200, headers);
      fs.createReadStream(filePath).pipe(res);
    }
  } catch (error) {
    console.error('Erro ao fazer streaming do arquivo local:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Erro durante o streaming do vídeo.' });
    }
  }
}

// Delete a video (local, Google Drive, Torrent, or YouTube)
export const deleteVideo = async (req, res) => {
  try {
    const { id } = req.params;
    const safeFilename = path.basename(id);
    const baseId = safeFilename.replace(/\.(mp4|webm|mkv|gdrive|torrent|torrent\.meta\.json|youtube|youtube\.meta\.json)$/, '');

    // If torrent, clean up from RAM immediately
    if (safeFilename.startsWith('torrent_') || baseId.startsWith('torrent_')) {
      const infoHash = baseId.replace(/^torrent_/, '');
      await torrentManager.removeTorrent(infoHash);
    }

    const candidateFiles = [
      path.join(config.uploadDir, safeFilename),
      path.join(config.uploadDir, `${safeFilename}.meta.json`),
      path.join(config.uploadDir, `${baseId}.gdrive`),
      path.join(config.uploadDir, `${baseId}.gdrive.meta.json`),
      path.join(config.uploadDir, `${baseId}.mp4`),
      path.join(config.uploadDir, `${baseId}.mp4.meta.json`),
      path.join(config.uploadDir, `${baseId}.torrent.meta.json`),
      path.join(config.uploadDir, `${baseId}.youtube`),
      path.join(config.uploadDir, `${baseId}.youtube.meta.json`)
    ];

    for (const p of candidateFiles) {
      if (fs.existsSync(p)) {
        try { await fs.promises.unlink(p); } catch (e) {}
      }
    }

    res.json({ message: 'Vídeo removido com sucesso.' });
  } catch (error) {
    console.error('Erro ao deletar vídeo:', error);
    res.status(500).json({ error: 'Erro ao deletar vídeo.' });
  }
};
