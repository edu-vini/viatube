import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '../data');
const ROOMS_FILE = path.join(DATA_DIR, 'rooms.json');

// Color palette for user avatars/nicknames
const USER_COLORS = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A',
  '#98D8C8', '#F7D794', '#786FA6', '#E77F67',
  '#63CDDA', '#CF6A87', '#546DE5', '#3DC1D3'
];

const getRandomColor = () => {
  return USER_COLORS[Math.floor(Math.random() * USER_COLORS.length)];
};

export const generateInviteToken = () => {
  return crypto.randomBytes(12).toString('hex');
};

export const getPersonalRoomId = (user) => {
  if (!user || (!user.id && !user.email)) return 'sala-pessoal';
  const rawName = (user.name || user.username || 'user')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 16) || 'usuario';

  const seed = String(user.id || user.email);
  const hash = crypto.createHash('sha256').update(seed).digest('hex').substring(0, 6);
  return `sala-${rawName}-${hash}`;
};

class RoomManager {
  constructor() {
    this.rooms = new Map();
    this.initStorage();
  }

  initStorage() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }

      if (fs.existsSync(ROOMS_FILE)) {
        const raw = fs.readFileSync(ROOMS_FILE, 'utf-8');
        const savedRooms = JSON.parse(raw);
        for (const [roomId, data] of Object.entries(savedRooms)) {
          this.rooms.set(roomId, {
            id: roomId,
            name: data.name || roomId,
            ownerId: data.ownerId,
            ownerName: data.ownerName,
            inviteToken: data.inviteToken || generateInviteToken(),
            allowedUserIds: new Set(data.allowedUserIds || (data.ownerId ? [data.ownerId] : [])),
            allowedUsers: data.allowedUsers || [],
            // Transient runtime state
            videoId: null,
            videoTitle: null,
            currentTime: 0,
            isPlaying: false,
            lastUpdate: Date.now(),
            users: new Map(),
            chatHistory: [],
            activeStream: null,
            activePlaylist: null
          });
        }
      }
    } catch (err) {
      console.error('Erro ao carregar dados de salas:', err);
    }
  }

  saveRooms() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }

      const serializable = {};
      for (const [roomId, room] of this.rooms.entries()) {
        serializable[roomId] = {
          name: room.name,
          ownerId: room.ownerId,
          ownerName: room.ownerName,
          inviteToken: room.inviteToken,
          allowedUserIds: Array.from(room.allowedUserIds || []),
          allowedUsers: room.allowedUsers || []
        };
      }

      fs.writeFileSync(ROOMS_FILE, JSON.stringify(serializable, null, 2), 'utf-8');
    } catch (err) {
      console.error('Erro ao salvar dados de salas:', err);
    }
  }

  createRoom(roomId, { name, ownerId, ownerName }) {
    const inviteToken = generateInviteToken();
    const allowedUserIds = new Set();
    const allowedUsers = [];

    if (ownerId) {
      allowedUserIds.add(ownerId);
      allowedUsers.push({
        id: ownerId,
        name: ownerName,
        role: 'owner',
        createdAt: new Date().toISOString()
      });
    }

    const room = {
      id: roomId,
      name: name || `Sala de ${ownerName || 'Usuário'}`,
      ownerId,
      ownerName,
      inviteToken,
      allowedUserIds,
      allowedUsers,
      videoId: null,
      videoTitle: null,
      currentTime: 0,
      isPlaying: false,
      lastUpdate: Date.now(),
      users: new Map(),
      chatHistory: [],
      activeStream: null,
      activePlaylist: null
    };

    this.rooms.set(roomId, room);
    this.saveRooms();
    return room;
  }

  checkAccess(roomId, user, inviteToken) {
    const personalRoomId = getPersonalRoomId(user);

    // If room doesn't exist yet
    if (!this.rooms.has(roomId)) {
      // If the user is accessing their own personal room, initialize it
      if (roomId === personalRoomId) {
        const room = this.createRoom(roomId, {
          name: `Sala de ${user.name || 'Usuário'}`,
          ownerId: user.id,
          ownerName: user.name || 'Usuário'
        });
        return { allowed: true, isOwner: true, room };
      }

      // Room doesn't exist and not personal
      return {
        allowed: false,
        reason: 'ROOM_NOT_FOUND',
        message: 'Esta sala não existe ou ainda não foi criada pelo proprietário.',
        personalRoomId
      };
    }

    const room = this.rooms.get(roomId);

    // If user is owner
    if (room.ownerId === user.id) {
      return { allowed: true, isOwner: true, room };
    }

    // If user is already on the allowed guests list
    if (room.allowedUserIds && room.allowedUserIds.has(user.id)) {
      return { allowed: true, isOwner: false, room };
    }

    // If valid invite token is provided
    if (inviteToken && inviteToken === room.inviteToken) {
      this.addAllowedUser(roomId, user);
      return { allowed: true, isOwner: false, room, isNewGuest: true };
    }

    // Otherwise, access denied
    return {
      allowed: false,
      reason: 'INVITE_REQUIRED',
      message: `A sala de ${room.ownerName || 'outro usuário'} é privada. Você precisa de um link de convite do dono para entrar.`,
      personalRoomId
    };
  }

  addAllowedUser(roomId, user) {
    const room = this.rooms.get(roomId);
    if (!room) return;

    if (!room.allowedUserIds) {
      room.allowedUserIds = new Set();
    }
    if (!room.allowedUsers) {
      room.allowedUsers = [];
    }

    if (!room.allowedUserIds.has(user.id)) {
      room.allowedUserIds.add(user.id);
      room.allowedUsers.push({
        id: user.id,
        name: user.name || user.username || 'Convidado',
        email: user.email || null,
        picture: user.picture || null,
        role: 'guest',
        joinedAt: new Date().toISOString()
      });
      this.saveRooms();
    }
  }

  regenerateInviteToken(roomId) {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    room.inviteToken = generateInviteToken();
    this.saveRooms();
    return room.inviteToken;
  }

  getRoom(roomId) {
    return this.rooms.get(roomId);
  }

  getOrCreateRoom(roomId) {
    if (!this.rooms.has(roomId)) {
      this.createRoom(roomId, {
        name: roomId,
        ownerId: null,
        ownerName: 'Público'
      });
    }
    return this.rooms.get(roomId);
  }

  joinRoom(roomId, socketId, userData = {}) {
    const room = this.getOrCreateRoom(roomId);
    const color = getRandomColor();
    const user = {
      socketId,
      id: userData.id || socketId,
      username: userData.name || userData.username || `Usuário_${socketId.substring(0, 4)}`,
      picture: userData.picture || null,
      email: userData.email || null,
      isOwner: room.ownerId === (userData.id || socketId),
      color
    };
    room.users.set(socketId, user);
    return { room, user };
  }

  leaveRoom(socketId) {
    for (const [roomId, room] of this.rooms.entries()) {
      if (room.users.has(socketId)) {
        const user = room.users.get(socketId);
        room.users.delete(socketId);

        let streamStopped = false;
        if (room.activeStream && room.activeStream.broadcasterSocketId === socketId) {
          room.activeStream = null;
          streamStopped = true;
        }

        if (room.users.size === 0) {
          room.isPlaying = false;
        }

        return { roomId, user, remainingUsers: Array.from(room.users.values()), streamStopped };
      }
    }
    return null;
  }

  getEffectiveTime(room) {
    if (!room.isPlaying) {
      return room.currentTime;
    }
    const elapsedSeconds = (Date.now() - room.lastUpdate) / 1000;
    return room.currentTime + elapsedSeconds;
  }

  updateVideoState(roomId, { action, time, videoId, videoTitle, startTime = 0 }) {
    const room = this.getOrCreateRoom(roomId);

    if (videoId !== undefined) {
      const initialTime = (typeof startTime === 'number' && Number.isFinite(startTime) && startTime > 0) ? startTime : 0;
      room.videoId = videoId;
      room.videoTitle = videoTitle || null;
      room.currentTime = initialTime;
      room.isPlaying = true;
      room.lastUpdate = Date.now();
      return room;
    }

    if (action === 'play') {
      room.currentTime = typeof time === 'number' ? time : this.getEffectiveTime(room);
      room.isPlaying = true;
      room.lastUpdate = Date.now();
    } else if (action === 'pause') {
      room.currentTime = typeof time === 'number' ? time : this.getEffectiveTime(room);
      room.isPlaying = false;
      room.lastUpdate = Date.now();
    } else if (action === 'seek') {
      room.currentTime = typeof time === 'number' ? time : room.currentTime;
      room.lastUpdate = Date.now();
    }

    return room;
  }

  addChatMessage(roomId, message) {
    const room = this.getOrCreateRoom(roomId);
    const chatItem = {
      id: `${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      ...message,
      timestamp: new Date().toISOString()
    };

    room.chatHistory.push(chatItem);
    if (room.chatHistory.length > 100) {
      room.chatHistory.shift();
    }

    return chatItem;
  }

  setStream(roomId, streamData) {
    const room = this.getOrCreateRoom(roomId);
    room.activeStream = streamData;
    return room;
  }

  clearStream(roomId) {
    const room = this.getOrCreateRoom(roomId);
    room.activeStream = null;
    return room;
  }

  setPlaylist(roomId, playlist, startIndex = 0) {
    const room = this.getOrCreateRoom(roomId);
    if (!playlist || !Array.isArray(playlist.items) || playlist.items.length === 0) {
      room.activePlaylist = null;
      return null;
    }

    const safeIndex = (startIndex >= 0 && startIndex < playlist.items.length) ? startIndex : 0;
    room.activePlaylist = {
      id: playlist.id,
      title: playlist.title,
      currentIndex: safeIndex,
      totalItems: playlist.items.length,
      items: playlist.items.map(it => ({
        id: it.id,
        videoId: it.videoId,
        title: it.title,
        type: it.type,
        thumbnail: it.thumbnail,
        author: it.author,
        formattedSize: it.formattedSize
      }))
    };

    const currentItem = room.activePlaylist.items[safeIndex];
    room.videoId = currentItem.videoId;
    room.videoTitle = currentItem.title;
    room.currentTime = 0;
    room.isPlaying = true;
    room.lastUpdate = Date.now();

    return {
      activePlaylist: room.activePlaylist,
      currentItem
    };
  }

  advancePlaylist(roomId, step = 1) {
    const room = this.getOrCreateRoom(roomId);
    if (!room.activePlaylist || !Array.isArray(room.activePlaylist.items)) {
      return null;
    }

    const newIndex = room.activePlaylist.currentIndex + step;
    if (newIndex < 0 || newIndex >= room.activePlaylist.items.length) {
      return null;
    }

    room.activePlaylist.currentIndex = newIndex;
    const currentItem = room.activePlaylist.items[newIndex];
    room.videoId = currentItem.videoId;
    room.videoTitle = currentItem.title;
    room.currentTime = 0;
    room.isPlaying = true;
    room.lastUpdate = Date.now();

    return {
      activePlaylist: room.activePlaylist,
      currentItem,
      isEnd: newIndex === room.activePlaylist.items.length - 1
    };
  }

  setPlaylistIndex(roomId, index) {
    const room = this.getOrCreateRoom(roomId);
    if (!room.activePlaylist || !Array.isArray(room.activePlaylist.items)) {
      return null;
    }

    if (index < 0 || index >= room.activePlaylist.items.length) {
      return null;
    }

    room.activePlaylist.currentIndex = index;
    const currentItem = room.activePlaylist.items[index];
    room.videoId = currentItem.videoId;
    room.videoTitle = currentItem.title;
    room.currentTime = 0;
    room.isPlaying = true;
    room.lastUpdate = Date.now();

    return {
      activePlaylist: room.activePlaylist,
      currentItem
    };
  }

  clearPlaylist(roomId) {
    const room = this.getOrCreateRoom(roomId);
    room.activePlaylist = null;
    return room;
  }

  getRoomState(roomId, userId) {
    const room = this.getOrCreateRoom(roomId);
    const isOwner = Boolean(userId && room.ownerId === userId);
    return {
      roomId: room.id,
      roomName: room.name,
      ownerId: room.ownerId,
      ownerName: room.ownerName,
      isOwner,
      inviteToken: isOwner || (userId && room.allowedUserIds?.has(userId)) ? room.inviteToken : null,
      videoId: room.videoId,
      videoTitle: room.videoTitle,
      currentTime: this.getEffectiveTime(room),
      isPlaying: room.isPlaying,
      activeStream: room.activeStream,
      activePlaylist: room.activePlaylist || null,
      users: Array.from(room.users.values()),
      chatHistory: room.chatHistory,
      allowedCount: room.allowedUsers ? room.allowedUsers.length : 1
    };
  }
}

export const roomManager = new RoomManager();
