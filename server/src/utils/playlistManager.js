import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '../data');
const PLAYLISTS_FILE = path.join(DATA_DIR, 'playlists.json');

class PlaylistManager {
  constructor() {
    this.playlists = new Map();
    this.initStorage();
  }

  initStorage() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }

      if (fs.existsSync(PLAYLISTS_FILE)) {
        const raw = fs.readFileSync(PLAYLISTS_FILE, 'utf-8');
        const saved = JSON.parse(raw);
        for (const [id, pl] of Object.entries(saved)) {
          this.playlists.set(id, {
            id,
            title: pl.title || 'Playlist Sem Título',
            description: pl.description || '',
            createdBy: pl.createdBy || { id: 'system', name: 'Sistema' },
            createdAt: pl.createdAt || new Date().toISOString(),
            updatedAt: pl.updatedAt || new Date().toISOString(),
            items: Array.isArray(pl.items) ? pl.items : []
          });
        }
      }
    } catch (err) {
      console.error('Erro ao inicializar armazenamento de playlists:', err);
    }
  }

  save() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }

      const obj = {};
      for (const [id, pl] of this.playlists.entries()) {
        obj[id] = pl;
      }

      fs.writeFileSync(PLAYLISTS_FILE, JSON.stringify(obj, null, 2), 'utf-8');
    } catch (err) {
      console.error('Erro ao salvar playlists:', err);
    }
  }

  getAll() {
    const list = Array.from(this.playlists.values());
    // Sort by updatedAt descending
    return list.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  }

  getById(id) {
    return this.playlists.get(id) || null;
  }

  create({ title, description, user }) {
    const id = `pl_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const newPlaylist = {
      id,
      title: (title || 'Nova Playlist').trim(),
      description: (description || '').trim(),
      createdBy: {
        id: user?.id || 'unknown',
        name: user?.name || 'Usuário'
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      items: []
    };

    this.playlists.set(id, newPlaylist);
    this.save();
    return newPlaylist;
  }

  update(id, { title, description }) {
    const pl = this.playlists.get(id);
    if (!pl) return null;

    if (title !== undefined && title.trim()) {
      pl.title = title.trim();
    }
    if (description !== undefined) {
      pl.description = description.trim();
    }
    pl.updatedAt = new Date().toISOString();

    this.save();
    return pl;
  }

  delete(id) {
    if (!this.playlists.has(id)) return false;
    this.playlists.delete(id);
    this.save();
    return true;
  }

  addItem(playlistId, { videoId, title, type, thumbnail, author, formattedSize }) {
    const pl = this.playlists.get(playlistId);
    if (!pl) return null;

    const itemId = `item_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const newItem = {
      id: itemId,
      videoId,
      title: title || videoId,
      type: type || 'local',
      thumbnail: thumbnail || null,
      author: author || null,
      formattedSize: formattedSize || null,
      addedAt: new Date().toISOString()
    };

    pl.items.push(newItem);
    pl.updatedAt = new Date().toISOString();
    this.save();
    return newItem;
  }

  removeItem(playlistId, itemId) {
    const pl = this.playlists.get(playlistId);
    if (!pl) return null;

    const initialLen = pl.items.length;
    pl.items = pl.items.filter(item => item.id !== itemId && item.videoId !== itemId);
    if (pl.items.length !== initialLen) {
      pl.updatedAt = new Date().toISOString();
      this.save();
      return true;
    }
    return false;
  }

  reorderItems(playlistId, itemIds) {
    const pl = this.playlists.get(playlistId);
    if (!pl || !Array.isArray(itemIds)) return null;

    const itemMap = new Map();
    for (const item of pl.items) {
      itemMap.set(item.id, item);
    }

    const reordered = [];
    for (const id of itemIds) {
      if (itemMap.has(id)) {
        reordered.push(itemMap.get(id));
        itemMap.delete(id);
      }
    }

    // Append any items that were not specified in itemIds
    for (const item of itemMap.values()) {
      reordered.push(item);
    }

    pl.items = reordered;
    pl.updatedAt = new Date().toISOString();
    this.save();
    return pl;
  }
}

export const playlistManager = new PlaylistManager();
