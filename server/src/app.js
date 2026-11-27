import http from 'http';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { Server as SocketIOServer } from 'socket.io';
import { config } from './config/config.js';
import videoRoutes from './routes/videoRoutes.js';
import authRoutes from './routes/authRoutes.js';
import playlistRoutes from './routes/playlistRoutes.js';
import { setupSocketHandlers } from './sockets/socketHandler.js';

// Global unhandled error handlers to keep server alive
process.on('unhandledRejection', (reason, promise) => {
  console.warn('Unhandled Rejection detected:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception detected:', err);
});

const app = express();
const server = http.createServer(app);

// Enable CORS for frontend
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'DELETE', 'OPTIONS']
}));

app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'ViaTube Server', timestamp: new Date().toISOString() });
});

// Auth, Video and Playlist routes
app.use('/api/auth', authRoutes);
app.use('/api/videos', videoRoutes);
app.use('/api/playlists', playlistRoutes);

// Socket.io configuration
const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  pingTimeout: 30000,
  pingInterval: 10000
});

// Initialize real-time handlers
setupSocketHandlers(io);

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Erro interno no servidor'
  });
});

server.listen(config.port, () => {
  console.log(`🚀 ViaTube Server rodando na porta ${config.port}`);
  console.log(`📁 Diretório de vídeos: ${config.uploadDir}`);
});
