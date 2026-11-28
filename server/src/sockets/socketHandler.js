import jwt from 'jsonwebtoken';
import { config } from '../config/config.js';
import { roomManager, getPersonalRoomId } from './roomManager.js';
import { playlistManager } from '../utils/playlistManager.js';

// Unique ID per server process lifetime so reconnecting clients can detect deploys/restarts
const SERVER_INSTANCE_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const setupSocketHandlers = (io) => {
  // Authentication Middleware for all Socket.IO connections
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) {
      return next(new Error('Autenticação necessária.'));
    }

    try {
      const decoded = jwt.verify(token, config.jwtSecret);
      socket.user = decoded;
      next();
    } catch (err) {
      return next(new Error('Token de autenticação inválido ou expirado.'));
    }
  });

  io.on('connection', (socket) => {
    let currentRoomId = null;
    const authUser = socket.user || { name: 'Visitante', id: socket.id };

    socket.emit('server_version', { instanceId: SERVER_INSTANCE_ID });

    // User joins a room (validates ownership or invitation)
    socket.on('join_room', ({ roomId, inviteToken }) => {
      const targetRoomId = (roomId && typeof roomId === 'string' && roomId.trim())
        ? roomId.trim().toLowerCase()
        : getPersonalRoomId(authUser);

      const access = roomManager.checkAccess(targetRoomId, authUser, inviteToken);

      if (!access.allowed) {
        socket.emit('join_error', {
          reason: access.reason,
          message: access.message,
          requestedRoomId: targetRoomId,
          personalRoomId: access.personalRoomId || getPersonalRoomId(authUser)
        });
        return;
      }

      // Leave previous room if currently in another
      if (currentRoomId && currentRoomId !== targetRoomId) {
        socket.leave(currentRoomId);
        const left = roomManager.leaveRoom(socket.id);
        if (left) {
          io.in(left.roomId).emit('user_left', {
            user: left.user,
            users: left.remainingUsers
          });
        }
      }

      currentRoomId = targetRoomId;
      socket.join(targetRoomId);

      const { room, user } = roomManager.joinRoom(targetRoomId, socket.id, authUser);

      // Send initial full room state to the joining user
      socket.emit('room_state', roomManager.getRoomState(targetRoomId, authUser.id));

      // Notify others in the room
      socket.to(targetRoomId).emit('user_joined', {
        user,
        users: Array.from(room.users.values())
      });

      // System notification in chat
      let entryText = `${user.username} entrou na sala.`;
      if (access.isNewGuest) {
        entryText = `🎉 ${user.username} aceitou o convite e agora tem acesso a esta sala!`;
      } else if (access.isOwner) {
        entryText = `👑 ${user.username} (anfitrião) entrou na sala.`;
      }

      const sysMsg = roomManager.addChatMessage(targetRoomId, {
        sender: 'Sistema',
        isSystem: true,
        text: entryText
      });
      io.in(targetRoomId).emit('new_message', sysMsg);
    });

    // Owner regenerates room invite token
    socket.on('regenerate_invite', () => {
      if (!currentRoomId) return;
      const room = roomManager.getRoom(currentRoomId);
      if (!room || room.ownerId !== authUser.id) {
        socket.emit('invite_error', { message: 'Apenas o proprietário da sala pode gerar um novo convite.' });
        return;
      }

      const newToken = roomManager.regenerateInviteToken(currentRoomId);
      socket.emit('invite_updated', {
        roomId: currentRoomId,
        inviteToken: newToken
      });

      const sysMsg = roomManager.addChatMessage(currentRoomId, {
        sender: 'Sistema',
        isSystem: true,
        text: '🔑 O anfitrião gerou um novo código de convite para a sala. Convites antigos foram invalidados.'
      });
      io.in(currentRoomId).emit('new_message', sysMsg);
    });

    // Synchronized video control (play, pause, seek)
    socket.on('video_action', ({ action, time }) => {
      if (!currentRoomId) return;

      const room = roomManager.updateVideoState(currentRoomId, { action, time });
      const username = authUser.name || 'Alguém';

      // Broadcast video action to all other clients in the room
      socket.to(currentRoomId).emit('video_action', {
        action,
        time,
        updatedBy: username,
        isPlaying: room.isPlaying
      });

      // Discreet system note in chat for significant actions
      let actionText = '';
      const formattedTime = new Date((time || 0) * 1000).toISOString().substr(14, 5);
      if (action === 'play') actionText = `${username} deu play no vídeo (${formattedTime}).`;
      else if (action === 'pause') actionText = `${username} pausou o vídeo (${formattedTime}).`;
      else if (action === 'seek') actionText = `${username} pulou para ${formattedTime}.`;

      if (actionText) {
        const sysMsg = roomManager.addChatMessage(currentRoomId, {
          sender: 'Sistema',
          isSystem: true,
          text: actionText
        });
        io.in(currentRoomId).emit('new_message', sysMsg);
      }
    });

    // Change current video in the room
    socket.on('change_video', ({ videoId, videoTitle, startTime = 0 }) => {
      if (!currentRoomId) return;

      const initialTime = (typeof startTime === 'number' && Number.isFinite(startTime) && startTime > 0) ? startTime : 0;
      const room = roomManager.getOrCreateRoom(currentRoomId);
      // If there was an active playlist and this manual change wasn't triggered by playlist
      if (room.activePlaylist) {
        const currentItem = room.activePlaylist.items[room.activePlaylist.currentIndex];
        if (!currentItem || currentItem.videoId !== videoId) {
          roomManager.clearPlaylist(currentRoomId);
          io.in(currentRoomId).emit('playlist_state', null);
        }
      }

      roomManager.updateVideoState(currentRoomId, {
        videoId,
        videoTitle,
        startTime: initialTime
      });

      const username = authUser.name || 'Alguém';

      io.in(currentRoomId).emit('video_changed', {
        videoId,
        videoTitle,
        startTime: initialTime,
        updatedBy: username
      });

      const resumeNote = initialTime > 0
        ? ` (retomando em ${new Date(initialTime * 1000).toISOString().substr(11, 8).replace(/^00:/, '')})`
        : '';
      const sysMsg = roomManager.addChatMessage(currentRoomId, {
        sender: 'Sistema',
        isSystem: true,
        text: `${username} colocou para tocar "${videoTitle || videoId}"${resumeNote}.`
      });
      io.in(currentRoomId).emit('new_message', sysMsg);
    });

    // Start playing a playlist in the room
    socket.on('start_playlist', ({ playlistId, startIndex = 0, startTime = 0 }) => {
      if (!currentRoomId || !playlistId) return;

      const playlist = playlistManager.getById(playlistId);
      if (!playlist || !playlist.items || playlist.items.length === 0) {
        socket.emit('playlist_error', { message: 'Playlist vazia ou não encontrada.' });
        return;
      }

      const initialTime = (typeof startTime === 'number' && Number.isFinite(startTime) && startTime > 0) ? startTime : 0;
      const result = roomManager.setPlaylist(currentRoomId, playlist, startIndex);
      if (!result) return;

      if (initialTime > 0) {
        roomManager.updateVideoState(currentRoomId, {
          videoId: result.currentItem.videoId,
          videoTitle: result.currentItem.title,
          startTime: initialTime
        });
      }

      const username = authUser.name || 'Alguém';

      io.in(currentRoomId).emit('playlist_state', result.activePlaylist);
      io.in(currentRoomId).emit('video_changed', {
        videoId: result.currentItem.videoId,
        videoTitle: result.currentItem.title,
        startTime: initialTime,
        updatedBy: username
      });

      const sysMsg = roomManager.addChatMessage(currentRoomId, {
        sender: 'Sistema',
        isSystem: true,
        text: `📋 ${username} iniciou a playlist "${playlist.title}" (${result.activePlaylist.currentIndex + 1}/${result.activePlaylist.totalItems}: "${result.currentItem.title}").`
      });
      io.in(currentRoomId).emit('new_message', sysMsg);
    });

    // Advance to next video in active playlist
    socket.on('playlist_next', () => {
      if (!currentRoomId) return;

      const result = roomManager.advancePlaylist(currentRoomId, 1);
      if (!result) return;

      const username = authUser.name || 'Alguém';

      io.in(currentRoomId).emit('playlist_state', result.activePlaylist);
      io.in(currentRoomId).emit('video_changed', {
        videoId: result.currentItem.videoId,
        videoTitle: result.currentItem.title,
        updatedBy: username
      });

      const sysMsg = roomManager.addChatMessage(currentRoomId, {
        sender: 'Sistema',
        isSystem: true,
        text: `⏭️ ${username} avançou a playlist para "${result.currentItem.title}" (${result.activePlaylist.currentIndex + 1}/${result.activePlaylist.totalItems}).`
      });
      io.in(currentRoomId).emit('new_message', sysMsg);
    });

    // Back to previous video in active playlist
    socket.on('playlist_prev', () => {
      if (!currentRoomId) return;

      const result = roomManager.advancePlaylist(currentRoomId, -1);
      if (!result) return;

      const username = authUser.name || 'Alguém';

      io.in(currentRoomId).emit('playlist_state', result.activePlaylist);
      io.in(currentRoomId).emit('video_changed', {
        videoId: result.currentItem.videoId,
        videoTitle: result.currentItem.title,
        updatedBy: username
      });

      const sysMsg = roomManager.addChatMessage(currentRoomId, {
        sender: 'Sistema',
        isSystem: true,
        text: `⏮️ ${username} voltou a playlist para "${result.currentItem.title}" (${result.activePlaylist.currentIndex + 1}/${result.activePlaylist.totalItems}).`
      });
      io.in(currentRoomId).emit('new_message', sysMsg);
    });

    // Jump to specific index in active playlist
    socket.on('playlist_goto', ({ index }) => {
      if (!currentRoomId || typeof index !== 'number') return;

      const result = roomManager.setPlaylistIndex(currentRoomId, index);
      if (!result) return;

      const username = authUser.name || 'Alguém';

      io.in(currentRoomId).emit('playlist_state', result.activePlaylist);
      io.in(currentRoomId).emit('video_changed', {
        videoId: result.currentItem.videoId,
        videoTitle: result.currentItem.title,
        updatedBy: username
      });

      const sysMsg = roomManager.addChatMessage(currentRoomId, {
        sender: 'Sistema',
        isSystem: true,
        text: `📋 ${username} pulou para "${result.currentItem.title}" na playlist (${result.activePlaylist.currentIndex + 1}/${result.activePlaylist.totalItems}).`
      });
      io.in(currentRoomId).emit('new_message', sysMsg);
    });

    // Stop active playlist
    socket.on('stop_playlist', () => {
      if (!currentRoomId) return;

      roomManager.clearPlaylist(currentRoomId);
      io.in(currentRoomId).emit('playlist_state', null);

      const username = authUser.name || 'Alguém';
      const sysMsg = roomManager.addChatMessage(currentRoomId, {
        sender: 'Sistema',
        isSystem: true,
        text: `⏹️ ${username} encerrou a reprodução da playlist.`
      });
      io.in(currentRoomId).emit('new_message', sysMsg);
    });

    // Video ended event (triggers auto-advance if playlist is active)
    socket.on('video_ended', ({ videoId }) => {
      if (!currentRoomId) return;

      const room = roomManager.getRoom(currentRoomId);
      if (!room || !room.activePlaylist) return;

      // Only act if the ended video matches currently playing video in the room
      if (room.videoId !== videoId) return;

      const result = roomManager.advancePlaylist(currentRoomId, 1);
      if (result) {
        // Next video available
        io.in(currentRoomId).emit('playlist_state', result.activePlaylist);
        io.in(currentRoomId).emit('video_changed', {
          videoId: result.currentItem.videoId,
          videoTitle: result.currentItem.title,
          updatedBy: 'Reprodução Automática'
        });

        const sysMsg = roomManager.addChatMessage(currentRoomId, {
          sender: 'Sistema',
          isSystem: true,
          text: `⏭️ [Playlist] Próximo vídeo: "${result.currentItem.title}" (${result.activePlaylist.currentIndex + 1}/${result.activePlaylist.totalItems}).`
        });
        io.in(currentRoomId).emit('new_message', sysMsg);
      } else {
        // End of playlist reached
        const title = room.activePlaylist.title;
        roomManager.clearPlaylist(currentRoomId);
        io.in(currentRoomId).emit('playlist_state', null);

        const sysMsg = roomManager.addChatMessage(currentRoomId, {
          sender: 'Sistema',
          isSystem: true,
          text: `🎉 Fim da reprodução da playlist "${title}".`
        });
        io.in(currentRoomId).emit('new_message', sysMsg);
      }
    });

    // Chat message from a user
    socket.on('send_message', ({ text }) => {
      if (!currentRoomId || !text || !text.trim()) return;

      const room = roomManager.getOrCreateRoom(currentRoomId);
      const user = room.users.get(socket.id);

      if (!user) return;

      const chatMsg = roomManager.addChatMessage(currentRoomId, {
        sender: user.username,
        picture: user.picture,
        color: user.color,
        isSystem: false,
        text: text.trim()
      });

      io.in(currentRoomId).emit('new_message', chatMsg);
    });

    // WebRTC Screen/Tab Sharing Handlers
    socket.on('start_stream', ({ streamTitle = 'Transmissão ao Vivo' } = {}) => {
      if (!currentRoomId) return;

      const streamData = {
        broadcasterSocketId: socket.id,
        broadcasterName: authUser.name,
        streamTitle
      };

      roomManager.setStream(currentRoomId, streamData);

      io.in(currentRoomId).emit('stream_started', streamData);

      const sysMsg = roomManager.addChatMessage(currentRoomId, {
        sender: 'Sistema',
        isSystem: true,
        text: `🔴 ${authUser.name} iniciou uma transmissão de tela/aba (${streamTitle}).`
      });
      io.in(currentRoomId).emit('new_message', sysMsg);
    });

    socket.on('stop_stream', () => {
      if (!currentRoomId) return;

      roomManager.clearStream(currentRoomId);
      io.in(currentRoomId).emit('stream_stopped', { broadcasterSocketId: socket.id });

      const sysMsg = roomManager.addChatMessage(currentRoomId, {
        sender: 'Sistema',
        isSystem: true,
        text: `⏹️ ${authUser.name} encerrou a transmissão ao vivo.`
      });
      io.in(currentRoomId).emit('new_message', sysMsg);
    });

    // Viewer requests a live stream from the broadcaster
    socket.on('request_stream', ({ broadcasterSocketId }) => {
      io.to(broadcasterSocketId).emit('viewer_request_stream', {
        viewerSocketId: socket.id,
        viewerName: authUser.name
      });
    });

    // Forward WebRTC signaling (Offer, Answer, ICE candidates)
    socket.on('webrtc_signal', ({ targetSocketId, signal }) => {
      if (!targetSocketId || !signal) return;

      io.to(targetSocketId).emit('webrtc_signal', {
        senderSocketId: socket.id,
        senderName: authUser.name,
        signal
      });
    });

    // Handle user disconnect
    socket.on('disconnect', () => {
      const left = roomManager.leaveRoom(socket.id);
      if (left) {
        const { roomId, user, remainingUsers, streamStopped } = left;
        io.in(roomId).emit('user_left', {
          user,
          users: remainingUsers
        });

        if (streamStopped) {
          io.in(roomId).emit('stream_stopped', { broadcasterSocketId: socket.id });
          const stopMsg = roomManager.addChatMessage(roomId, {
            sender: 'Sistema',
            isSystem: true,
            text: '⏹️ A transmissão ao vivo foi encerrada pois o transmissor se desconectou.'
          });
          io.in(roomId).emit('new_message', stopMsg);
        }

        const sysMsg = roomManager.addChatMessage(roomId, {
          sender: 'Sistema',
          isSystem: true,
          text: `${user.username} saiu da sala.`
        });
        io.in(roomId).emit('new_message', sysMsg);
      }
    });
  });
};
