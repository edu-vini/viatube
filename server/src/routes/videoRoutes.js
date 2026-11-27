import express from 'express';
import {
  listVideos,
  uploadVideo,
  streamVideo,
  deleteVideo,
  previewGoogleDrive,
  addGoogleDrive,
  downloadGoogleDrive,
  getDownloadStatus,
  previewTorrent,
  addTorrent,
  getTorrentLiveStats,
  previewYouTube,
  addYouTube
} from '../controllers/videoController.js';
import { upload, uploadTorrent } from '../middleware/uploadMiddleware.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();

// Protect all video routes with authentication
router.use(authenticateToken);

// Torrent integration routes (100% in-memory ephemeral streaming)
router.post('/torrent/preview', uploadTorrent.single('torrentFile'), previewTorrent);
router.post('/torrent', uploadTorrent.single('torrentFile'), addTorrent);
router.get('/torrent/:infoHash/stats', getTorrentLiveStats);

// Google Drive integration routes
router.post('/gdrive/preview', previewGoogleDrive);
router.post('/gdrive', addGoogleDrive);
router.get('/gdrive/download-status', getDownloadStatus);
router.post('/gdrive/:id/download', downloadGoogleDrive);

// YouTube integration routes
router.post('/youtube/preview', previewYouTube);
router.post('/youtube', addYouTube);

// Standard video routes
router.get('/', listVideos);
router.post('/upload', upload.single('video'), uploadVideo);
router.get('/:id/stream', streamVideo);
router.delete('/:id', deleteVideo);

export default router;
