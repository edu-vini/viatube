import fs from 'fs';
import path from 'path';

// Compatibility auto-patch for WebTorrent arr2hex string vs Uint8Array
try {
  const torrentJsPath = path.resolve('node_modules/webtorrent/lib/torrent.js');
  if (fs.existsSync(torrentJsPath)) {
    let code = fs.readFileSync(torrentJsPath, 'utf-8');
    if (code.includes('arr2hex(parsedTorrent.infoHash)')) {
      code = code.split('arr2hex(parsedTorrent.infoHash)').join("(typeof parsedTorrent.infoHash === 'string' ? parsedTorrent.infoHash : arr2hex(parsedTorrent.infoHash))");
      fs.writeFileSync(torrentJsPath, code, 'utf-8');
    }
  }
} catch (e) {}

import WebTorrent from 'webtorrent';
import memoryChunkStore from 'memory-chunk-store';

export const DEFAULT_TRACKERS = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.tracker.cl:1337/announce',
  'udp://tracker.openbittorrent.com:6969/announce',
  'udp://tracker.torrent.eu.org:451/announce',
  'udp://open.stealth.si:80/announce',
  'udp://explodie.org:6969/announce',
  'udp://tracker.tiny-vps.com:6969/announce',
  'udp://p4p.arenabg.com:1337/announce',
  'wss://tracker.openwebtorrent.com',
  'wss://tracker.webtorrent.dev',
  'wss://tracker.files.fm:7073/announce'
];

class TorrentManager {
  constructor() {
    this.client = new WebTorrent({
      tracker: true,
      dht: true,
      utp: false, // Critical: utp-native causes segmentation fault on Node 20 / Linux x64
      webSeeds: true
    });

    // Safe override for client.remove to avoid unhandled rejections if torrent is not found
    const origRemove = this.client.remove.bind(this.client);
    this.client.remove = async (torrentId, opts, cb) => {
      try {
        return await origRemove(torrentId, opts, cb);
      } catch (err) {
        if (typeof cb === 'function') cb(null);
        return null;
      }
    };

    // infoHash -> { torrent, videoFile, title, originalSource, createdAt, lastAccessed }
    this.torrents = new Map();

    this.client.on('error', (err) => {
      console.warn('WebTorrent client warning:', err.message);
    });
  }

  /**
   * Helper to identify the primary video file in a torrent
   */
  findPrimaryVideoFile(torrent) {
    if (!torrent.files || torrent.files.length === 0) return null;

    const videoExtensions = ['.mp4', '.mkv', '.webm', '.avi', '.mov', '.flv', '.wmv', '.m4v'];
    const videoFiles = torrent.files.filter(f => {
      const ext = path.extname(f.name).toLowerCase();
      return videoExtensions.includes(ext);
    });

    if (videoFiles.length === 0) {
      // Fallback to largest file
      return torrent.files.reduce((prev, curr) => (curr.length > prev.length ? curr : prev), torrent.files[0]);
    }

    // Sort by largest file size (primary movie/episode)
    videoFiles.sort((a, b) => b.length - a.length);
    return videoFiles[0];
  }

  /**
   * Add a torrent (magnet link or buffer) with 100% in-memory storage (Zero Disk)
   * @param {string|Buffer} torrentInput 
   * @param {{ title?: string, timeoutMs?: number }} [options]
   * @returns {Promise<{ infoHash: string, title: string, name: string, size: number, mimeType: string, numPeers: number, magnetUri: string }>}
   */
  async addTorrent(torrentInput, options = {}) {
    let input = torrentInput;
    // Auto-normalize raw 40-char infoHash into magnet link
    if (typeof input === 'string') {
      const trimmed = input.trim();
      if (/^[0-9a-fA-F]{40}$/.test(trimmed)) {
        input = `magnet:?xt=urn:btih:${trimmed}`;
      } else {
        input = trimmed;
      }
    }

    let existing = null;
    try {
      existing = await this.client.get(input);
    } catch (e) {}

    return new Promise((resolve, reject) => {
      const timeoutMs = options.timeoutMs || 30000;
      let timedOut = false;
      let activeTorrent = null;

      const timer = setTimeout(() => {
        timedOut = true;
        if (activeTorrent && !activeTorrent.metadata) {
          try {
            activeTorrent.destroy();
          } catch (e) {}
        }
        reject(new Error('Tempo esgotado ao buscar metadados do Torrent/Magnet. Verifique se o link tem peers/seeds ativos.'));
      }, timeoutMs);

      try {
        // If already added to client
        if (existing) {
          activeTorrent = existing;
        } else {
          activeTorrent = this.client.add(input, {
            store: memoryChunkStore,
            announce: DEFAULT_TRACKERS
          });
        }

        activeTorrent.on('error', (err) => {
          console.warn(`Erro no torrent ${activeTorrent?.infoHash || ''}:`, err.message);
        });

        const onMetadata = () => {
          if (timedOut) return;
          clearTimeout(timer);

          const videoFile = this.findPrimaryVideoFile(activeTorrent);
          const infoHash = activeTorrent.infoHash;
          const mimeType = this.getContentType(videoFile?.name || 'video.mp4');
          const title = options.title || videoFile?.name || activeTorrent.name;

          const unsupportedAudioPattern = /\b(ddp\w*|eac-?3|e-?ac-?3|ac-?3|dts\w*|truehd)\b/i;
          const detectedByName = unsupportedAudioPattern.test(activeTorrent.name || '') || unsupportedAudioPattern.test(videoFile?.name || '') || unsupportedAudioPattern.test(options.title || '');
          const audioCodec = detectedByName ? 'eac3' : 'aac';
          const needsAudioTranscode = detectedByName;

          this.torrents.set(infoHash, {
            torrent: activeTorrent,
            videoFile,
            title,
            originalSource: typeof input === 'string' ? input : activeTorrent.magnetURI,
            createdAt: new Date().toISOString(),
            lastAccessed: Date.now(),
            audioCodec,
            needsAudioTranscode
          });

          resolve({
            infoHash,
            title,
            name: activeTorrent.name,
            size: videoFile?.length || activeTorrent.length,
            mimeType,
            numPeers: activeTorrent.numPeers,
            magnetUri: activeTorrent.magnetURI,
            audioCodec,
            needsAudioTranscode
          });
        };

        if (activeTorrent.metadata) {
          onMetadata();
        } else {
          activeTorrent.once('metadata', onMetadata);
        }
      } catch (err) {
        clearTimeout(timer);
        reject(err);
      }
    });
  }

  /**
   * Gets or restores an active torrent
   */
  async getOrRestoreTorrent(infoHash, fallbackSource) {
    if (this.torrents.has(infoHash)) {
      const data = this.torrents.get(infoHash);
      data.lastAccessed = Date.now();
      return data;
    }

    let existingTorrent = null;
    try {
      existingTorrent = await this.client.get(infoHash);
    } catch (e) {}

    if (existingTorrent && existingTorrent.metadata) {
      const videoFile = this.findPrimaryVideoFile(existingTorrent);
      const unsupportedAudioPattern = /\b(ddp\w*|eac-?3|e-?ac-?3|ac-?3|dts\w*|truehd)\b/i;
      const detectedByName = unsupportedAudioPattern.test(existingTorrent.name || '') || unsupportedAudioPattern.test(videoFile?.name || '');
      const data = {
        torrent: existingTorrent,
        videoFile,
        title: videoFile?.name || existingTorrent.name,
        originalSource: fallbackSource || existingTorrent.magnetURI,
        createdAt: new Date().toISOString(),
        lastAccessed: Date.now(),
        audioCodec: detectedByName ? 'eac3' : 'aac',
        needsAudioTranscode: detectedByName
      };
      this.torrents.set(infoHash, data);
      return data;
    }

    if (fallbackSource) {
      await this.addTorrent(fallbackSource);
      return this.torrents.get(infoHash);
    }

    return null;
  }

  /**
   * Creates a readable stream for a torrent with HTTP 206 range support
   */
  async createStream(infoHash, rangeHeader, fallbackSource) {
    const data = await this.getOrRestoreTorrent(infoHash, fallbackSource);
    if (!data || !data.videoFile) {
      throw new Error('Arquivo de vídeo do torrent não encontrado ou metadados ainda não prontos.');
    }

    const file = data.videoFile;
    const fileSize = file.length;
    const contentType = this.getContentType(file.name);

    if (rangeHeader) {
      const parts = rangeHeader.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

      if (start >= fileSize || end >= fileSize) {
        return {
          status: 416,
          headers: { 'Content-Range': `bytes */${fileSize}` }
        };
      }

      const chunkSize = end - start + 1;
      const stream = file.createReadStream({ start, end });

      return {
        status: 206,
        headers: {
          'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunkSize,
          'Content-Type': contentType
        },
        stream
      };
    }

    const stream = file.createReadStream();
    return {
      status: 200,
      headers: {
        'Content-Length': fileSize,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes'
      },
      stream
    };
  }

  /**
   * Maps file extension to MIME type
   */
  getContentType(filename) {
    const ext = path.extname(filename).toLowerCase();
    const map = {
      '.mp4': 'video/mp4',
      '.m4v': 'video/mp4',
      '.webm': 'video/webm',
      '.ogg': 'video/ogg',
      '.mov': 'video/quicktime',
      '.mkv': 'video/x-matroska',
      '.avi': 'video/x-msvideo'
    };
    return map[ext] || 'video/mp4';
  }

  /**
   * Destroys and cleans a torrent from memory
   */
  async removeTorrent(infoHash) {
    try {
      const data = this.torrents.get(infoHash);
      if (data && data.torrent) {
        try {
          await new Promise(resolve => data.torrent.destroy(resolve));
        } catch (e) {}
      } else {
        try {
          const clientTorrent = await this.client.get(infoHash);
          if (clientTorrent) {
            await new Promise(resolve => clientTorrent.destroy(resolve));
          }
        } catch (e) {}
      }
    } catch (e) {
      // ignore
    } finally {
      this.torrents.delete(infoHash);
    }
  }

  /**
   * Get torrent live stats (peers, speed, buffer progress)
   */
  getTorrentStats(infoHash) {
    const data = this.torrents.get(infoHash);
    if (!data || !data.torrent) return null;

    const t = data.torrent;
    return {
      infoHash,
      numPeers: t.numPeers,
      downloadSpeed: t.downloadSpeed,
      uploadSpeed: t.uploadSpeed,
      progress: Math.round(t.progress * 100),
      downloaded: t.downloaded
    };
  }
}

export const torrentManager = new TorrentManager();
