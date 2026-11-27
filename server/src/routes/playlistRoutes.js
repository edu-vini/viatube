import express from 'express';
import {
  listPlaylists,
  getPlaylist,
  createPlaylist,
  updatePlaylist,
  deletePlaylist,
  addPlaylistItem,
  removePlaylistItem,
  reorderPlaylistItems
} from '../controllers/playlistController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();

// Require authentication for all playlist operations
router.use(authenticateToken);

router.get('/', listPlaylists);
router.post('/', createPlaylist);
router.get('/:id', getPlaylist);
router.put('/:id', updatePlaylist);
router.delete('/:id', deletePlaylist);

router.post('/:id/items', addPlaylistItem);
router.delete('/:id/items/:itemId', removePlaylistItem);
router.put('/:id/items/reorder', reorderPlaylistItems);

export default router;
