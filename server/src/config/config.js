import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const config = {
  port: process.env.PORT || 3000,
  uploadDir: process.env.UPLOAD_DIR || path.resolve(__dirname, '../../videos'),
  // Max video size in bytes (e.g. 2GB default)
  maxFileSize: parseInt(process.env.MAX_FILE_SIZE || '2147483648', 10),
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  jwtSecret: process.env.JWT_SECRET || 'viatube-secret-key-change-in-production',
  allowedMimeTypes: [
    'video/mp4',
    'video/webm',
    'video/ogg',
    'video/quicktime',
    'video/x-matroska',
    'video/x-msvideo'
  ]
};
