import { playlistManager } from '../utils/playlistManager.js';

export const listPlaylists = (req, res) => {
  try {
    const playlists = playlistManager.getAll();
    res.json(playlists);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar playlists.' });
  }
};

export const getPlaylist = (req, res) => {
  try {
    const { id } = req.params;
    const playlist = playlistManager.getById(id);
    if (!playlist) {
      return res.status(404).json({ error: 'Playlist não encontrada.' });
    }
    res.json(playlist);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar playlist.' });
  }
};

export const createPlaylist = (req, res) => {
  try {
    const { title, description } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'O título da playlist é obrigatório.' });
    }

    const playlist = playlistManager.create({
      title: title.trim(),
      description: description ? description.trim() : '',
      user: req.user
    });

    res.status(201).json(playlist);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao criar playlist.' });
  }
};

export const updatePlaylist = (req, res) => {
  try {
    const { id } = req.params;
    const { title, description } = req.body;

    const updated = playlistManager.update(id, { title, description });
    if (!updated) {
      return res.status(404).json({ error: 'Playlist não encontrada.' });
    }

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar playlist.' });
  }
};

export const deletePlaylist = (req, res) => {
  try {
    const { id } = req.params;
    const deleted = playlistManager.delete(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Playlist não encontrada.' });
    }

    res.json({ message: 'Playlist removida com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao remover playlist.' });
  }
};

export const addPlaylistItem = (req, res) => {
  try {
    const { id } = req.params;
    const { videoId, title, type, thumbnail, author, formattedSize } = req.body;

    if (!videoId) {
      return res.status(400).json({ error: 'O identificador do vídeo é obrigatório.' });
    }

    const playlist = playlistManager.getById(id);
    if (!playlist) {
      return res.status(404).json({ error: 'Playlist não encontrada.' });
    }

    const item = playlistManager.addItem(id, {
      videoId,
      title: title || videoId,
      type,
      thumbnail,
      author,
      formattedSize
    });

    res.status(201).json({ message: 'Vídeo adicionado à playlist!', item, playlist: playlistManager.getById(id) });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao adicionar vídeo à playlist.' });
  }
};

export const removePlaylistItem = (req, res) => {
  try {
    const { id, itemId } = req.params;
    const removed = playlistManager.removeItem(id, itemId);
    if (!removed) {
      return res.status(404).json({ error: 'Item ou playlist não encontrado.' });
    }

    res.json({ message: 'Item removido da playlist.', playlist: playlistManager.getById(id) });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao remover item da playlist.' });
  }
};

export const reorderPlaylistItems = (req, res) => {
  try {
    const { id } = req.params;
    const { itemIds } = req.body;

    if (!Array.isArray(itemIds)) {
      return res.status(400).json({ error: 'Lista de identificadores de itens inválida.' });
    }

    const playlist = playlistManager.reorderItems(id, itemIds);
    if (!playlist) {
      return res.status(404).json({ error: 'Playlist não encontrada.' });
    }

    res.json(playlist);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao reordenar itens da playlist.' });
  }
};
