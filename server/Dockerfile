FROM node:20-alpine

WORKDIR /app

# Install system dependencies (ffmpeg for real-time audio transcoding)
RUN apk add --no-cache ffmpeg

# Copy dependency definition
COPY package.json ./

# Install dependencies
RUN npm install --production

# Copy source code
COPY src/ ./src/

# Create directory for videos
RUN mkdir -p /app/videos

EXPOSE 3000

ENV PORT=3000 \
    UPLOAD_DIR=/app/videos

CMD ["node", "src/app.js"]
