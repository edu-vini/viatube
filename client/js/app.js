/**
 * ViaTube Client Application
 * Google Authentication, Synchronized Video Player, Real-time Chat & WebRTC Live Streaming
 */

// Application State
const state = {
  token: localStorage.getItem('viatube_token') || null,
  user: null,
  socket: null,
  roomId: 'geral',
  inviteToken: null,
  roomInviteToken: null,
  isRoomOwner: false,
  userColor: '#818cf8',
  currentVideo: null,
  isRemoteAction: false,
  isSyncing: false,
  videos: [],
  users: [],
  playlists: [],
  activePlaylist: null,
  currentDetailPlaylistId: null,
  videoToAddToPlaylist: null
};

// Sync Configuration: tolerância de atraso (em segundos) para evitar sincronizações constantes desnecessárias
const DRIFT_TOLERANCE_SECONDS = 5.0;
let remoteActionTimer = null;

function setRemoteActionWindow(durationMs = 1500) {
  state.isRemoteAction = true;
  if (remoteActionTimer) clearTimeout(remoteActionTimer);
  remoteActionTimer = setTimeout(() => {
    state.isRemoteAction = false;
  }, durationMs);
}

// WebRTC State for Screen / Tab Sharing (Disney+, etc.)
const webrtcState = {
  localStream: null,
  isBroadcasting: false,
  peerConnections: new Map(), // viewerSocketId -> RTCPeerConnection
  viewerPeerConnection: null, // RTCPeerConnection to broadcaster
  activeStream: null,
  rtcConfig: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  }
};

// DOM Elements
const elements = {
  // Auth & Screens
  loginScreen: document.getElementById('loginScreen'),
  appContainer: document.getElementById('appContainer'),
  googleBtnWrapper: document.getElementById('googleBtnWrapper'),
  btnLogout: document.getElementById('btnLogout'),
  userAvatarImg: document.getElementById('userAvatarImg'),

  // Navigation & User
  currentRoomDisplay: document.getElementById('currentRoomDisplay'),
  roomRoleBadge: document.getElementById('roomRoleBadge'),
  btnMyRoom: document.getElementById('btnMyRoom'),
  btnChangeRoom: document.getElementById('btnChangeRoom'),
  btnCopyInvite: document.getElementById('btnCopyInvite'),
  btnRegenerateInvite: document.getElementById('btnRegenerateInvite'),
  userNameDisplay: document.getElementById('userNameDisplay'),
  userAvatarDot: document.getElementById('userAvatarDot'),
  onlineCount: document.getElementById('onlineCount'),
  
  // Live Screen Share
  btnToggleScreenShare: document.getElementById('btnToggleScreenShare'),
  screenShareBtnText: document.getElementById('screenShareBtnText'),
  btnQuickScreenShare: document.getElementById('btnQuickScreenShare'),
  liveStreamBadge: document.getElementById('liveStreamBadge'),
  liveStreamAuthor: document.getElementById('liveStreamAuthor'),

  // Video Player
  videoWrapper: document.getElementById('videoWrapper'),
  player: document.getElementById('mainVideoPlayer'),
  noVideoOverlay: document.getElementById('noVideoOverlay'),
  currentVideoTitle: document.getElementById('currentVideoTitle'),
  currentVideoSub: document.getElementById('currentVideoSub'),
  syncStatusPill: document.getElementById('syncStatusPill'),
  syncStatusText: document.getElementById('syncStatusText'),
  btnResync: document.getElementById('btnResync'),
  btnQuickUpload: document.getElementById('btnQuickUpload'),
  btnBrowseVideos: document.getElementById('btnBrowseVideos'),
  landscapeChatOverlay: document.getElementById('landscapeChatOverlay'),
  btnLandscapeFsPrompt: document.getElementById('btnLandscapeFsPrompt'),
  btnPlayerFullscreen: document.getElementById('btnPlayerFullscreen'),
  btnFsChatToggle: document.getElementById('btnFsChatToggle'),
  fsChatInputBar: document.getElementById('fsChatInputBar'),
  fsChatInput: document.getElementById('fsChatInput'),
  btnFsSend: document.getElementById('btnFsSend'),
  customPlayerControls: document.getElementById('customPlayerControls'),
  customTimelineContainer: document.getElementById('customTimelineContainer'),
  customTimelineBuffered: document.getElementById('customTimelineBuffered'),
  customTimelineProgress: document.getElementById('customTimelineProgress'),
  customTimelineThumb: document.getElementById('customTimelineThumb'),
  customTimelineTooltip: document.getElementById('customTimelineTooltip'),
  btnCustomPlay: document.getElementById('btnCustomPlay'),
  btnCustomPrev: document.getElementById('btnCustomPrev'),
  btnCustomNext: document.getElementById('btnCustomNext'),
  btnCustomMute: document.getElementById('btnCustomMute'),
  customVolumeSlider: document.getElementById('customVolumeSlider'),
  customTimeDisplay: document.getElementById('customTimeDisplay'),
  btnCustomResync: document.getElementById('btnCustomResync'),
  centerPlayPulse: document.getElementById('centerPlayPulse'),
  
  // Playlist Banner
  playlistPlayingBanner: document.getElementById('playlistPlayingBanner'),
  playlistBannerTitle: document.getElementById('playlistBannerTitle'),
  playlistBannerCounter: document.getElementById('playlistBannerCounter'),
  btnPlaylistPrev: document.getElementById('btnPlaylistPrev'),
  btnPlaylistNext: document.getElementById('btnPlaylistNext'),
  btnPlaylistStop: document.getElementById('btnPlaylistStop'),

  // Tabs & Sidebar
  tabButtons: document.querySelectorAll('.tab-btn'),
  tabContents: document.querySelectorAll('.tab-content'),
  chatMessages: document.getElementById('chatMessages'),
  chatForm: document.getElementById('chatForm'),
  chatInput: document.getElementById('chatInput'),
  btnSendMessage: document.getElementById('btnSendMessage'),
  videoList: document.getElementById('videoList'),
  videoCountBadge: document.getElementById('videoCountBadge'),
  btnRefreshVideos: document.getElementById('btnRefreshVideos'),
  usersList: document.getElementById('usersList'),

  // Playlists Tab & Views
  playlistsTab: document.getElementById('playlistsTab'),
  playlistCountBadge: document.getElementById('playlistCountBadge'),
  playlistsMainView: document.getElementById('playlistsMainView'),
  playlistsList: document.getElementById('playlistsList'),
  playlistDetailView: document.getElementById('playlistDetailView'),
  detailPlaylistTitle: document.getElementById('detailPlaylistTitle'),
  detailPlaylistMeta: document.getElementById('detailPlaylistMeta'),
  playlistItemsList: document.getElementById('playlistItemsList'),
  btnOpenCreatePlaylistModal: document.getElementById('btnOpenCreatePlaylistModal'),
  btnRefreshPlaylists: document.getElementById('btnRefreshPlaylists'),
  btnBackToPlaylists: document.getElementById('btnBackToPlaylists'),
  btnPlayFullPlaylist: document.getElementById('btnPlayFullPlaylist'),
  btnAddVideoToDetailPlaylist: document.getElementById('btnAddVideoToDetailPlaylist'),
  btnDeleteCurrentPlaylist: document.getElementById('btnDeleteCurrentPlaylist'),

  // Playlist Modals
  createPlaylistModal: document.getElementById('createPlaylistModal'),
  createPlaylistForm: document.getElementById('createPlaylistForm'),
  newPlaylistTitleInput: document.getElementById('newPlaylistTitleInput'),
  newPlaylistDescInput: document.getElementById('newPlaylistDescInput'),
  btnCloseCreatePlaylistModal: document.getElementById('btnCloseCreatePlaylistModal'),
  btnCancelCreatePlaylist: document.getElementById('btnCancelCreatePlaylist'),

  addToPlaylistModal: document.getElementById('addToPlaylistModal'),
  addToPlaylistVideoTitle: document.getElementById('addToPlaylistVideoTitle'),
  addToPlaylistOptions: document.getElementById('addToPlaylistOptions'),
  quickPlaylistTitleInput: document.getElementById('quickPlaylistTitleInput'),
  btnQuickCreateAndAdd: document.getElementById('btnQuickCreateAndAdd'),
  btnCloseAddToPlaylistModal: document.getElementById('btnCloseAddToPlaylistModal'),

  pickVideosModal: document.getElementById('pickVideosModal'),
  pickVideosSearchInput: document.getElementById('pickVideosSearchInput'),
  pickVideosList: document.getElementById('pickVideosList'),
  btnClosePickVideosModal: document.getElementById('btnClosePickVideosModal'),

  // Upload & Add Video Modal
  btnOpenUploadModal: document.getElementById('btnOpenUploadModal'),
  btnCloseUploadModal: document.getElementById('btnCloseUploadModal'),
  btnCancelUpload: document.getElementById('btnCancelUpload'),
  uploadModal: document.getElementById('uploadModal'),
  uploadForm: document.getElementById('uploadForm'),
  dropZone: document.getElementById('dropZone'),
  videoFileInput: document.getElementById('videoFileInput'),
  videoTitleInput: document.getElementById('videoTitleInput'),
  selectedFileInfo: document.getElementById('selectedFileInfo'),
  selectedFileName: document.getElementById('selectedFileName'),
  selectedFileSize: document.getElementById('selectedFileSize'),
  btnRemoveSelectedFile: document.getElementById('btnRemoveSelectedFile'),
  uploadProgressContainer: document.getElementById('uploadProgressContainer'),
  uploadProgressBar: document.getElementById('uploadProgressBar'),
  uploadProgressPercent: document.getElementById('uploadProgressPercent'),
  uploadStatusText: document.getElementById('uploadStatusText'),
  btnSubmitUpload: document.getElementById('btnSubmitUpload'),

  // Google Drive & Modal Tabs
  btnQuickGdrive: document.getElementById('btnQuickGdrive'),
  btnOpenGdriveModal: document.getElementById('btnOpenGdriveModal'),
  tabBtnLocalUpload: document.getElementById('tabBtnLocalUpload'),
  tabBtnGdrive: document.getElementById('tabBtnGdrive'),
  gdriveForm: document.getElementById('gdriveForm'),
  gdriveUrlInput: document.getElementById('gdriveUrlInput'),
  btnVerifyGdrive: document.getElementById('btnVerifyGdrive'),
  gdrivePreviewCard: document.getElementById('gdrivePreviewCard'),
  gdrivePreviewTitle: document.getElementById('gdrivePreviewTitle'),
  gdrivePreviewSize: document.getElementById('gdrivePreviewSize'),
  gdrivePreviewStatus: document.getElementById('gdrivePreviewStatus'),
  gdriveCustomTitleInput: document.getElementById('gdriveCustomTitleInput'),
  gdriveProgressContainer: document.getElementById('gdriveProgressContainer'),
  gdriveProgressBar: document.getElementById('gdriveProgressBar'),
  gdriveProgressPercent: document.getElementById('gdriveProgressPercent'),
  gdriveStatusText: document.getElementById('gdriveStatusText'),
  btnCancelGdrive: document.getElementById('btnCancelGdrive'),
  btnSubmitGdrive: document.getElementById('btnSubmitGdrive'),

  // Torrent & Magnet (RAM)
  btnQuickTorrent: document.getElementById('btnQuickTorrent'),
  btnOpenTorrentModal: document.getElementById('btnOpenTorrentModal'),
  tabBtnTorrent: document.getElementById('tabBtnTorrent'),
  torrentForm: document.getElementById('torrentForm'),
  magnetInput: document.getElementById('magnetInput'),
  btnVerifyTorrent: document.getElementById('btnVerifyTorrent'),
  torrentDropZone: document.getElementById('torrentDropZone'),
  torrentFileInput: document.getElementById('torrentFileInput'),
  selectedTorrentFileInfo: document.getElementById('selectedTorrentFileInfo'),
  selectedTorrentFileName: document.getElementById('selectedTorrentFileName'),
  selectedTorrentFileSize: document.getElementById('selectedTorrentFileSize'),
  btnRemoveSelectedTorrentFile: document.getElementById('btnRemoveSelectedTorrentFile'),
  torrentPreviewCard: document.getElementById('torrentPreviewCard'),
  torrentPreviewTitle: document.getElementById('torrentPreviewTitle'),
  torrentPreviewSize: document.getElementById('torrentPreviewSize'),
  torrentPreviewPeers: document.getElementById('torrentPreviewPeers'),
  torrentCustomTitleInput: document.getElementById('torrentCustomTitleInput'),
  torrentProgressContainer: document.getElementById('torrentProgressContainer'),
  torrentProgressBar: document.getElementById('torrentProgressBar'),
  torrentProgressPercent: document.getElementById('torrentProgressPercent'),
  torrentStatusText: document.getElementById('torrentStatusText'),
  btnCancelTorrent: document.getElementById('btnCancelTorrent'),
  btnSubmitTorrent: document.getElementById('btnSubmitTorrent'),

  // YouTube Integration
  youtubePlayerContainer: document.getElementById('youtubePlayerContainer'),
  btnQuickYoutube: document.getElementById('btnQuickYoutube'),
  btnOpenYoutubeModal: document.getElementById('btnOpenYoutubeModal'),
  tabBtnYoutube: document.getElementById('tabBtnYoutube'),
  youtubeForm: document.getElementById('youtubeForm'),
  youtubeUrlInput: document.getElementById('youtubeUrlInput'),
  btnVerifyYoutube: document.getElementById('btnVerifyYoutube'),
  btnTestYoutubeExample: document.getElementById('btnTestYoutubeExample'),
  youtubePreviewCard: document.getElementById('youtubePreviewCard'),
  youtubePreviewThumb: document.getElementById('youtubePreviewThumb'),
  youtubePreviewTitle: document.getElementById('youtubePreviewTitle'),
  youtubePreviewAuthor: document.getElementById('youtubePreviewAuthor'),
  youtubeCustomTitleInput: document.getElementById('youtubeCustomTitleInput'),
  youtubeProgressContainer: document.getElementById('youtubeProgressContainer'),
  youtubeProgressBar: document.getElementById('youtubeProgressBar'),
  youtubeStatusText: document.getElementById('youtubeStatusText'),
  btnCancelYoutube: document.getElementById('btnCancelYoutube'),
  btnSubmitYoutube: document.getElementById('btnSubmitYoutube'),

  // Toast
  toastContainer: document.getElementById('toastContainer')
};

/* ==========================================================================
   Helper Functions (Toasts, Formatting, Storage)
   ========================================================================== */

function showToast(message, type = 'info', duration = 3500) {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  
  let icon = 'fa-info-circle';
  if (type === 'success') icon = 'fa-check-circle';
  if (type === 'error') icon = 'fa-triangle-exclamation';
  if (type === 'warning') icon = 'fa-circle-exclamation';

  toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${message}</span>`;
  elements.toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(50px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

function setSyncIndicator(isSyncing, text = 'Sincronizado') {
  if (isSyncing) {
    elements.syncStatusPill.classList.add('syncing');
    elements.syncStatusText.textContent = text;
  } else {
    elements.syncStatusPill.classList.remove('syncing');
    elements.syncStatusText.textContent = text;
  }
}

/* ==========================================================================
   Custom App Dialog System (Replaces browser prompt, confirm, alert)
   ========================================================================== */

let dialogResolver = null;

function showCustomDialog({
  type = 'confirm', // 'confirm' | 'prompt' | 'alert'
  title = 'Confirmação',
  message = '',
  hint = '',
  defaultValue = '',
  placeholder = '',
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  danger = false,
  icon = null,
  variant = null
}) {
  return new Promise((resolve) => {
    // If a dialog was somehow already active, close it first
    if (dialogResolver) {
      dialogResolver(type === 'prompt' ? null : false);
      dialogResolver = null;
    }

    const modal = document.getElementById('customDialogModal');
    if (!modal) {
      if (type === 'prompt') return resolve(window.prompt(message, defaultValue));
      if (type === 'confirm') return resolve(window.confirm(message));
      window.alert(message);
      return resolve(true);
    }

    const titleEl = document.getElementById('dialogTitle');
    const messageEl = document.getElementById('dialogMessage');
    const promptContainer = document.getElementById('dialogPromptContainer');
    const promptInput = document.getElementById('dialogPromptInput');
    const hintBox = document.getElementById('dialogHintBox');
    const hintText = document.getElementById('dialogHintText');
    const btnCancel = document.getElementById('dialogBtnCancel');
    const btnConfirm = document.getElementById('dialogBtnConfirm');
    const btnClose = document.getElementById('dialogBtnClose');
    const iconWrapper = document.getElementById('dialogIconWrapper');
    const iconEl = document.getElementById('dialogIcon');

    // Title and Message
    titleEl.textContent = title;
    messageEl.textContent = message;

    // Hint
    if (hint && hint.trim()) {
      hintText.textContent = hint.trim();
      hintBox.classList.remove('hidden');
    } else {
      hintBox.classList.add('hidden');
    }

    // Determine variant & icon defaults
    const chosenVariant = variant || (danger ? 'danger' : type === 'prompt' ? 'info' : 'info');
    iconWrapper.className = `dialog-icon-wrapper variant-${chosenVariant}`;

    let defaultIcon = 'fa-solid fa-circle-question';
    if (danger) defaultIcon = 'fa-solid fa-triangle-exclamation';
    else if (type === 'prompt') defaultIcon = 'fa-solid fa-door-open';
    else if (type === 'alert') defaultIcon = 'fa-solid fa-circle-info';

    iconEl.className = icon || defaultIcon;

    // Confirm button styling
    btnConfirm.textContent = confirmText;
    btnConfirm.className = danger ? 'btn btn-danger' : 'btn btn-primary';

    // Cancel button visibility
    if (type === 'alert') {
      btnCancel.classList.add('hidden');
    } else {
      btnCancel.classList.remove('hidden');
      btnCancel.textContent = cancelText;
    }

    // Prompt input setup
    if (type === 'prompt') {
      promptContainer.classList.remove('hidden');
      promptInput.value = defaultValue || '';
      promptInput.placeholder = placeholder || '';
    } else {
      promptContainer.classList.add('hidden');
    }

    const cleanup = () => {
      modal.classList.remove('active');
      modal.setAttribute('aria-hidden', 'true');
      document.removeEventListener('keydown', handleKeyDown);
      modal.removeEventListener('click', handleBackdropClick);
      btnConfirm.onclick = null;
      btnCancel.onclick = null;
      if (btnClose) btnClose.onclick = null;
    };

    const closeDialog = (result) => {
      cleanup();
      if (dialogResolver) {
        const res = dialogResolver;
        dialogResolver = null;
        res(result);
      }
    };

    const handleConfirm = () => {
      if (type === 'prompt') {
        closeDialog(promptInput.value);
      } else {
        closeDialog(true);
      }
    };

    const handleCancel = () => {
      if (type === 'prompt') {
        closeDialog(null);
      } else {
        closeDialog(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleCancel();
      } else if (e.key === 'Enter') {
        if (e.target === promptInput || e.target === btnConfirm || document.activeElement === promptInput) {
          e.preventDefault();
          e.stopPropagation();
          handleConfirm();
        }
      }
    };

    const handleBackdropClick = (e) => {
      if (e.target === modal) {
        handleCancel();
      }
    };

    dialogResolver = resolve;

    btnConfirm.onclick = handleConfirm;
    btnCancel.onclick = handleCancel;
    if (btnClose) btnClose.onclick = handleCancel;
    document.addEventListener('keydown', handleKeyDown);
    modal.addEventListener('click', handleBackdropClick);

    // Open modal
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');

    // Auto-focus after opening
    requestAnimationFrame(() => {
      if (type === 'prompt') {
        promptInput.focus();
        promptInput.select();
      } else {
        btnConfirm.focus();
      }
    });
  });
}

function customConfirm(options) {
  return showCustomDialog({ ...options, type: 'confirm' });
}

function customPrompt(options) {
  return showCustomDialog({ ...options, type: 'prompt' });
}

function customAlert(options) {
  return showCustomDialog({ ...options, type: 'alert' });
}

window.customConfirm = customConfirm;
window.customPrompt = customPrompt;
window.customAlert = customAlert;

/* ==========================================================================
   Authentication & Login Flow (Google Only)
   ========================================================================== */

async function initAuth() {
  const urlParams = new URLSearchParams(window.location.search);
  const roomParam = urlParams.get('room');
  const inviteParam = urlParams.get('invite');

  if (roomParam) {
    state.roomId = roomParam.toLowerCase().trim();
  }
  if (inviteParam) {
    state.inviteToken = inviteParam.trim();
  }
  elements.currentRoomDisplay.textContent = state.roomId;

  if (state.token) {
    try {
      const res = await fetch('/api/auth/me', {
        headers: { 'Authorization': `Bearer ${state.token}` }
      });
      if (res.ok) {
        const data = await res.json();
        onLoginSuccess(data.user, state.token);
        return;
      }
    } catch (e) {
      console.warn('Erro ao verificar sessão salva:', e);
    }
    logout();
  }

  showLoginScreen();
}

async function showLoginScreen() {
  elements.loginScreen.classList.add('active');
  elements.appContainer.classList.add('hidden');

  try {
    const res = await fetch('/api/auth/config');
    const authConfig = await res.json();

    if (authConfig.googleClientId) {
      setupGoogleButton(authConfig.googleClientId);
    }
  } catch (err) {
    console.warn('Erro ao obter configuração de autenticação:', err);
  }
}

function setupGoogleButton(googleClientId) {
  const tryInitGoogle = () => {
    if (window.google && window.google.accounts) {
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: handleGoogleCredentialResponse,
        auto_select: false
      });

      const container = document.getElementById('g_id_signin_placeholder');
      if (container) {
        window.google.accounts.id.renderButton(container, {
          theme: 'filled_blue',
          size: 'large',
          text: 'signin_with',
          shape: 'pill',
          width: 280
        });
      }
    } else {
      setTimeout(tryInitGoogle, 200);
    }
  };

  tryInitGoogle();
}

async function handleGoogleCredentialResponse(response) {
  try {
    const res = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: response.credential })
    });

    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Falha ao autenticar com Google', 'error');
      return;
    }

    showToast(`Bem-vindo, ${data.user.name}!`, 'success');
    onLoginSuccess(data.user, data.token);
  } catch (err) {
    console.error('Erro na requisição Google:', err);
    showToast('Erro ao comunicar com o servidor', 'error');
  }
}

function onLoginSuccess(user, token) {
  state.user = user;
  state.token = token;
  localStorage.setItem('viatube_token', token);

  const urlParams = new URLSearchParams(window.location.search);
  const roomParam = urlParams.get('room');
  if (!roomParam && user.personalRoomId) {
    state.roomId = user.personalRoomId;
    elements.currentRoomDisplay.textContent = state.roomId;
    window.history.replaceState({}, '', `${window.location.pathname}?room=${encodeURIComponent(state.roomId)}`);
  }

  elements.userNameDisplay.textContent = user.name;
  if (user.picture) {
    elements.userAvatarImg.src = user.picture;
    elements.userAvatarImg.classList.remove('hidden');
    elements.userAvatarDot.classList.add('hidden');
  } else {
    elements.userAvatarImg.classList.add('hidden');
    elements.userAvatarDot.classList.remove('hidden');
  }

  elements.loginScreen.classList.remove('active');
  elements.appContainer.classList.remove('hidden');

  startMainApp();
}

function logout() {
  if (webrtcState.isBroadcasting) {
    stopBroadcasting();
  }

  state.token = null;
  state.user = null;
  localStorage.removeItem('viatube_token');

  if (state.socket) {
    state.socket.disconnect();
    state.socket = null;
  }

  elements.loginScreen.classList.add('active');
  elements.appContainer.classList.add('hidden');
  showToast('Você saiu da sessão.', 'info');
}

/* ==========================================================================
   Main Application Initialization
   ========================================================================== */

function startMainApp() {
  setupTabs();
  setupPlayer();
  setupSocket();
  fetchVideoLibrary();
  fetchPlaylists();
  setupPlaylistUI();
  setupEventListeners();
}

/* ==========================================================================
   Socket.io Connection & Sync Events
   ========================================================================== */

let serverInstanceId = null;

function showUpdateBanner() {
  const banner = document.getElementById('appUpdateBanner');
  if (!banner) return;
  banner.classList.remove('hidden');

  const reloadBtn = document.getElementById('btnReloadForUpdate');
  const dismissBtn = document.getElementById('btnDismissUpdate');
  if (reloadBtn && !reloadBtn.dataset.bound) {
    reloadBtn.dataset.bound = '1';
    reloadBtn.addEventListener('click', () => window.location.reload());
  }
  if (dismissBtn && !dismissBtn.dataset.bound) {
    dismissBtn.dataset.bound = '1';
    dismissBtn.addEventListener('click', () => banner.classList.add('hidden'));
  }
}

function setupSocket() {
  if (state.socket) {
    state.socket.disconnect();
  }

  state.socket = io({
    auth: {
      token: state.token
    },
    reconnectionDelayMax: 10000
  });

  state.socket.on('server_version', ({ instanceId } = {}) => {
    if (!instanceId) return;
    if (serverInstanceId === null) {
      serverInstanceId = instanceId;
    } else if (serverInstanceId !== instanceId) {
      showUpdateBanner();
    }
  });

  state.socket.on('connect', () => {
    console.log('Conectado ao servidor ViaTube Socket');

    state.socket.emit('join_room', {
      roomId: state.roomId,
      inviteToken: state.inviteToken
    });
  });

  state.socket.on('connect_error', (err) => {
    console.error('Erro de conexão socket:', err.message);
    if (err.message.includes('Autenticação') || err.message.includes('Token')) {
      showToast('Sessão expirada. Faça login novamente.', 'error');
      logout();
    }
  });

  // Handle room access denied (requires invite or private)
  state.socket.on('join_error', (data) => {
    console.warn('Erro ao entrar na sala:', data);
    showToast(data.message || 'Acesso negado à sala.', 'warning', 5000);

    const fallbackRoom = data.personalRoomId || state.user?.personalRoomId || 'sala-pessoal';
    state.roomId = fallbackRoom;
    state.inviteToken = null;

    const newUrl = `${window.location.pathname}?room=${encodeURIComponent(fallbackRoom)}`;
    window.history.replaceState({}, '', newUrl);

    elements.currentRoomDisplay.textContent = fallbackRoom;

    state.socket.emit('join_room', {
      roomId: fallbackRoom
    });
  });

  // Receive full room state upon joining
  state.socket.on('room_state', (roomData) => {
    state.roomId = roomData.roomId;
    state.roomInviteToken = roomData.inviteToken;
    state.isRoomOwner = roomData.isOwner;

    if (elements.currentRoomDisplay) {
      elements.currentRoomDisplay.textContent = roomData.roomName || roomData.roomId;
      elements.currentRoomDisplay.title = roomData.isOwner ? 'Sua sala pessoal' : `Sala de ${roomData.ownerName || 'Anfitrião'}`;
    }

    if (elements.roomRoleBadge) {
      elements.roomRoleBadge.classList.remove('hidden');
      if (roomData.isOwner) {
        elements.roomRoleBadge.textContent = '👑 Minha Sala';
        elements.roomRoleBadge.className = 'room-role-badge owner';
        if (elements.btnRegenerateInvite) elements.btnRegenerateInvite.classList.remove('hidden');
        if (elements.btnMyRoom) elements.btnMyRoom.classList.add('hidden');
      } else {
        elements.roomRoleBadge.textContent = `👥 Convidado (${roomData.ownerName || 'Anfitrião'})`;
        elements.roomRoleBadge.className = 'room-role-badge guest';
        if (elements.btnRegenerateInvite) elements.btnRegenerateInvite.classList.add('hidden');
        if (elements.btnMyRoom) elements.btnMyRoom.classList.remove('hidden');
      }
    }

    if (roomData.users) {
      updateUsersList(roomData.users);
    }

    if (roomData.chatHistory) {
      elements.chatMessages.innerHTML = '';
      roomData.chatHistory.forEach(msg => appendChatMessage(msg));
    }

    // Check if there is an active live stream
    if (roomData.activeStream) {
      webrtcState.activeStream = roomData.activeStream;
      joinLiveStream(roomData.activeStream);
    } else if (roomData.videoId) {
      // Se o mesmo vídeo já está carregado, não recarrega o elemento; ajusta apenas se a diferença exceder a tolerância
      const isSameVideo = state.currentVideo && state.currentVideo.id === roomData.videoId;
      if (isSameVideo) {
        if (roomData.videoId.startsWith('youtube_')) {
          if (isYtReady && ytPlayer && ytPlayer.getCurrentTime) {
            const curYtTime = ytPlayer.getCurrentTime();
            const diff = Math.abs(curYtTime - (roomData.currentTime || 0));
            if (diff > DRIFT_TOLERANCE_SECONDS) {
              setRemoteActionWindow(1500);
              ytPlayer.seekTo(roomData.currentTime, true);
            }
            const pState = ytPlayer.getPlayerState ? ytPlayer.getPlayerState() : -1;
            if (roomData.isPlaying && pState !== 1) { // 1 = YT.PlayerState.PLAYING
              setRemoteActionWindow(1000);
              ytPlayer.playVideo();
            } else if (!roomData.isPlaying && pState === 1) {
              setRemoteActionWindow(1000);
              ytPlayer.pauseVideo();
            }
          }
        } else if (elements.player.src) {
          const diff = Math.abs(elements.player.currentTime - (roomData.currentTime || 0));
          if (diff > DRIFT_TOLERANCE_SECONDS) {
            setRemoteActionWindow(1500);
            elements.player.currentTime = roomData.currentTime;
          }
          if (roomData.isPlaying && elements.player.paused) {
            setRemoteActionWindow(1000);
            elements.player.play().catch(console.warn);
          } else if (!roomData.isPlaying && !elements.player.paused) {
            setRemoteActionWindow(1000);
            elements.player.pause();
          }
        }
      } else {
        loadVideo(roomData.videoId, roomData.videoTitle, roomData.currentTime, roomData.isPlaying);
      }
    } else {
      showNoVideoOverlay();
    }

    // Active playlist in room
    if (roomData.activePlaylist) {
      updatePlaylistState(roomData.activePlaylist);
    } else {
      updatePlaylistState(null);
    }
  });

  // Handle playlist synchronization
  state.socket.on('playlist_state', (activePlaylist) => {
    updatePlaylistState(activePlaylist);
  });

  state.socket.on('playlist_error', (data) => {
    showToast(data.message || 'Erro ao processar playlist.', 'error');
  });

  // Handle remote video actions
  state.socket.on('video_action', (data) => {
    if (!webrtcState.activeStream && !webrtcState.isBroadcasting) {
      handleRemoteVideoAction(data);
    }
  });

  // Handle video changed by someone in the room
  state.socket.on('video_changed', (data) => {
    if (webrtcState.isBroadcasting) {
      stopBroadcasting();
    }
    closeViewerLiveStream();
    showToast(`${data.updatedBy} colocou um novo vídeo`, 'info');
    loadVideo(data.videoId, data.videoTitle, data.startTime || 0, true);
  });

  // Invite token updated by owner
  state.socket.on('invite_updated', (data) => {
    state.roomInviteToken = data.inviteToken;
    showToast('🔑 Novo código de convite gerado com sucesso!', 'success', 3500);
  });

  state.socket.on('invite_error', (data) => {
    showToast(data.message || 'Erro ao atualizar convite.', 'error', 3500);
  });

  // WebRTC Signaling: Live Stream Started
  state.socket.on('stream_started', (streamData) => {
    if (webrtcState.isBroadcasting) return;
    webrtcState.activeStream = streamData;
    showToast(`🔴 ${streamData.broadcasterName} iniciou uma transmissão ao vivo!`, 'info', 4000);
    joinLiveStream(streamData);
  });

  // WebRTC Signaling: Live Stream Stopped
  state.socket.on('stream_stopped', (data) => {
    if (webrtcState.isBroadcasting) {
      stopBroadcasting();
    } else {
      closeViewerLiveStream();
      showToast('A transmissão ao vivo foi encerrada.', 'info');
      showNoVideoOverlay();
    }
  });

  // Broadcaster receives request to stream to a viewer
  state.socket.on('viewer_request_stream', async ({ viewerSocketId, viewerName }) => {
    if (!webrtcState.isBroadcasting || !webrtcState.localStream) return;

    if (webrtcState.peerConnections.has(viewerSocketId)) {
      webrtcState.peerConnections.get(viewerSocketId).close();
    }

    const pc = new RTCPeerConnection(webrtcState.rtcConfig);
    webrtcState.peerConnections.set(viewerSocketId, pc);

    webrtcState.localStream.getTracks().forEach(track => {
      pc.addTrack(track, webrtcState.localStream);
    });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        state.socket.emit('webrtc_signal', {
          targetSocketId: viewerSocketId,
          signal: { type: 'candidate', candidate: event.candidate }
        });
      }
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      state.socket.emit('webrtc_signal', {
        targetSocketId: viewerSocketId,
        signal: { type: 'offer', sdp: pc.localDescription }
      });
    } catch (err) {
      console.error('Erro ao gerar oferta WebRTC para espectador:', err);
    }
  });

  // Handle incoming WebRTC signaling (Offer, Answer, Candidate)
  state.socket.on('webrtc_signal', async ({ senderSocketId, signal }) => {
    if (signal.type === 'offer') {
      // Viewer receiving offer from broadcaster
      if (webrtcState.viewerPeerConnection) {
        webrtcState.viewerPeerConnection.close();
      }

      const pc = new RTCPeerConnection(webrtcState.rtcConfig);
      webrtcState.viewerPeerConnection = pc;

      pc.ontrack = (event) => {
        elements.player.srcObject = event.streams[0];
        elements.player.muted = false;
        elements.player.play().catch(e => {
          console.warn('Autoplay bloqueado para stream ao vivo:', e);
          showToast('Clique no player para liberar áudio da transmissão', 'info');
        });
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          state.socket.emit('webrtc_signal', {
            targetSocketId: senderSocketId,
            signal: { type: 'candidate', candidate: event.candidate }
          });
        }
      };

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        state.socket.emit('webrtc_signal', {
          targetSocketId: senderSocketId,
          signal: { type: 'answer', sdp: pc.localDescription }
        });
      } catch (err) {
        console.error('Erro ao processar oferta WebRTC:', err);
      }

    } else if (signal.type === 'answer') {
      // Broadcaster receiving answer from viewer
      const pc = webrtcState.peerConnections.get(senderSocketId);
      if (pc) {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        } catch (err) {
          console.error('Erro ao aplicar resposta WebRTC:', err);
        }
      }
    } else if (signal.type === 'candidate') {
      // ICE Candidate exchange
      try {
        if (webrtcState.isBroadcasting) {
          const pc = webrtcState.peerConnections.get(senderSocketId);
          if (pc) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          }
        } else if (webrtcState.viewerPeerConnection) {
          await webrtcState.viewerPeerConnection.addIceCandidate(new RTCIceCandidate(signal.candidate));
        }
      } catch (err) {
        console.warn('Erro ao adicionar ICE candidate:', err);
      }
    }
  });

  // Chat message
  state.socket.on('new_message', (msg) => {
    appendChatMessage(msg);
  });

  // User join / leave
  state.socket.on('user_joined', (data) => {
    updateUsersList(data.users);
  });

  state.socket.on('user_left', (data) => {
    updateUsersList(data.users);
    if (webrtcState.peerConnections.has(data.user.socketId)) {
      webrtcState.peerConnections.get(data.user.socketId).close();
      webrtcState.peerConnections.delete(data.user.socketId);
    }
  });

  state.socket.on('disconnect', () => {
    setSyncIndicator(true, 'Reconectando...');
  });
}

/* ==========================================================================
   WebRTC Live Screen / Tab Sharing (Disney+, Netflix, YouTube)
   ========================================================================== */

async function toggleScreenShare() {
  if (webrtcState.isBroadcasting) {
    stopBroadcasting();
  } else {
    await startBroadcasting();
  }
}

async function startBroadcasting() {
  try {
    showToast('💡 Selecione a aba do Disney+ e marque a opção "Compartilhar áudio da aba"', 'info', 6000);

    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        cursor: 'always',
        displaySurface: 'browser'
      },
      audio: true
    });

    webrtcState.localStream = stream;
    webrtcState.isBroadcasting = true;
    webrtcState.activeStream = {
      broadcasterSocketId: state.socket.id,
      broadcasterName: state.user.name,
      streamTitle: 'Disney+ / Tela'
    };

    // Update UI
    elements.screenShareBtnText.textContent = 'Parar Transmissão';
    elements.btnToggleScreenShare.classList.add('is-broadcasting');
    elements.liveStreamBadge.classList.remove('hidden');
    elements.liveStreamAuthor.textContent = 'Transmitindo (Você)';
    elements.currentVideoTitle.textContent = 'Transmissão ao Vivo: Disney+ / Tela';
    elements.currentVideoSub.textContent = `Você está transmitindo para todos na sala "${state.roomId}"`;
    elements.noVideoOverlay.classList.remove('active');

    // Pause YouTube if playing
    if (isYtReady && ytPlayer && ytPlayer.pauseVideo) {
      try { ytPlayer.pauseVideo(); } catch (e) {}
    }
    stopYouTubeTimeTracking();
    if (elements.youtubePlayerContainer) {
      elements.youtubePlayerContainer.classList.add('hidden');
    }
    elements.player.style.display = '';

    // Attach stream to local player (mute local to avoid echo)
    elements.player.src = '';
    elements.player.removeAttribute('src');
    elements.player.srcObject = stream;
    elements.player.muted = true;
    elements.player.play().catch(console.warn);

    // When the user clicks the browser's native "Stop sharing" button
    stream.getVideoTracks()[0].onended = () => {
      stopBroadcasting();
    };

    // Notify room through socket
    state.socket.emit('start_stream', {
      streamTitle: 'Disney+ / Tela'
    });

    showToast('Você está transmitindo ao vivo!', 'success');
  } catch (err) {
    if (err.name !== 'NotAllowedError') {
      console.error('Erro ao iniciar compartilhamento de tela:', err);
      showToast('Não foi possível iniciar a transmissão', 'error');
    }
  }
}

function stopBroadcasting() {
  if (!webrtcState.isBroadcasting) return;

  webrtcState.isBroadcasting = false;
  webrtcState.activeStream = null;

  if (webrtcState.localStream) {
    webrtcState.localStream.getTracks().forEach(t => t.stop());
    webrtcState.localStream = null;
  }

  for (const [viewerId, pc] of webrtcState.peerConnections.entries()) {
    pc.close();
  }
  webrtcState.peerConnections.clear();

  // Reset UI
  elements.screenShareBtnText.textContent = 'Transmitir Tela';
  elements.btnToggleScreenShare.classList.remove('is-broadcasting');
  elements.liveStreamBadge.classList.add('hidden');
  elements.player.srcObject = null;
  elements.player.muted = false;

  state.socket.emit('stop_stream');
  showNoVideoOverlay();
  showToast('Transmissão encerrada.', 'info');
}

function joinLiveStream(streamData) {
  // Pause YouTube if playing
  if (isYtReady && ytPlayer && ytPlayer.pauseVideo) {
    try { ytPlayer.pauseVideo(); } catch (e) {}
  }
  stopYouTubeTimeTracking();
  if (elements.youtubePlayerContainer) {
    elements.youtubePlayerContainer.classList.add('hidden');
  }
  elements.player.style.display = '';

  elements.liveStreamBadge.classList.remove('hidden');
  elements.liveStreamAuthor.textContent = streamData.broadcasterName;
  elements.currentVideoTitle.textContent = `Ao Vivo: ${streamData.streamTitle}`;
  elements.currentVideoSub.textContent = `Transmitido por ${streamData.broadcasterName} via WebRTC`;
  elements.noVideoOverlay.classList.remove('active');

  elements.player.src = '';
  elements.player.removeAttribute('src');

  // Request stream from the broadcaster
  state.socket.emit('request_stream', {
    broadcasterSocketId: streamData.broadcasterSocketId
  });
}

function closeViewerLiveStream() {
  if (webrtcState.viewerPeerConnection) {
    webrtcState.viewerPeerConnection.close();
    webrtcState.viewerPeerConnection = null;
  }
  webrtcState.activeStream = null;
  elements.liveStreamBadge.classList.add('hidden');
  elements.player.srcObject = null;
}

/* ==========================================================================
   YouTube IFrame Player Integration & Real-time Sync
   ========================================================================== */

let ytPlayer = null;
let isYtReady = false;
let pendingYtVideo = null;
let ytTrackingInterval = null;
let lastYtLocalTime = 0;
let ytApiScriptLoading = false;

function loadYouTubeApiScript() {
  if (window.YT && window.YT.Player) return;
  if (ytApiScriptLoading) return;
  ytApiScriptLoading = true;
  if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    const firstScript = document.getElementsByTagName('script')[0];
    if (firstScript && firstScript.parentNode) {
      firstScript.parentNode.insertBefore(tag, firstScript);
    } else {
      document.head.appendChild(tag);
    }
  }
}

window.onYouTubeIframeAPIReady = function() {
  console.log('YouTube IFrame API carregada com sucesso');
  if (pendingYtVideo) {
    const { videoId, startTime, shouldPlay } = pendingYtVideo;
    pendingYtVideo = null;
    ensureYouTubePlayer(videoId, startTime, shouldPlay);
  }
};

function ensureYouTubePlayer(cleanId, startTime = 0, shouldPlay = true) {
  if (elements.youtubePlayerContainer) {
    elements.youtubePlayerContainer.classList.remove('hidden');
  }

  // If YouTube Player API is not loaded yet
  if (!window.YT || !window.YT.Player) {
    pendingYtVideo = { videoId: cleanId, startTime, shouldPlay };
    loadYouTubeApiScript();
    return;
  }

  // If player already exists and is ready
  if (isYtReady && ytPlayer && typeof ytPlayer.loadVideoById === 'function') {
    executeLoadYouTube(cleanId, startTime, shouldPlay);
    return;
  }

  // Prepare DOM target inside youtubePlayerContainer
  let playerContainer = elements.youtubePlayerContainer || document.getElementById('youtubePlayerContainer');
  if (!playerContainer) return;

  let targetDiv = document.getElementById('youtubePlayer');
  if (!targetDiv || targetDiv.tagName === 'IFRAME') {
    if (targetDiv) targetDiv.remove();
    targetDiv = document.createElement('div');
    targetDiv.id = 'youtubePlayer';
    playerContainer.appendChild(targetDiv);
  }

  try {
    isYtReady = false;
    ytPlayer = new YT.Player('youtubePlayer', {
      width: '100%',
      height: '100%',
      videoId: cleanId,
      playerVars: {
        autoplay: shouldPlay ? 1 : 0,
        controls: 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        enablejsapi: 1,
        start: Math.floor(startTime || 0)
      },
      events: {
        onReady: (event) => {
          isYtReady = true;
          console.log('YouTube Player pronto para reprodução');
          if (startTime > 0) {
            try { event.target.seekTo(startTime, true); } catch (e) {}
          }
          if (shouldPlay) {
            try { event.target.playVideo(); } catch (e) {}
          }
        },
        onStateChange: onYouTubeStateChange,
        onError: (err) => {
          console.error('Erro no player do YouTube:', err.data);
          showToast('Erro ao reproduzir vídeo do YouTube (código ' + err.data + '). O vídeo pode ter restrição de incorporação.', 'error');
        }
      }
    });
  } catch (err) {
    console.error('Erro ao instanciar player do YouTube:', err);
    showToast('Falha ao inicializar player do YouTube: ' + err.message, 'error');
  }
}

function onYouTubeStateChange(event) {
  if (!state.currentVideo || !state.currentVideo.id.startsWith('youtube_')) return;
  if (webrtcState.activeStream || webrtcState.isBroadcasting) return;

  const playerState = event.data;

  if (playerState === YT.PlayerState.PLAYING) {
    startYouTubeTimeTracking();
    if (state.isRemoteAction) return;

    const curTime = (ytPlayer && ytPlayer.getCurrentTime) ? ytPlayer.getCurrentTime() : 0;
    lastYtLocalTime = curTime;
    setSyncIndicator(false, 'Reproduzindo');
    state.socket?.emit('video_action', {
      action: 'play',
      time: curTime
    });
  } else if (playerState === YT.PlayerState.PAUSED) {
    stopYouTubeTimeTracking();
    saveCurrentVideoProgress();
    if (state.isRemoteAction) return;

    const curTime = (ytPlayer && ytPlayer.getCurrentTime) ? ytPlayer.getCurrentTime() : 0;
    lastYtLocalTime = curTime;
    setSyncIndicator(false, 'Pausado');
    state.socket?.emit('video_action', {
      action: 'pause',
      time: curTime
    });
  } else if (playerState === YT.PlayerState.ENDED) {
    stopYouTubeTimeTracking();
    if (state.currentVideo) {
      clearVideoProgress(state.currentVideo.id);
    }
    if (state.currentVideo && state.socket) {
      state.socket.emit('video_ended', { videoId: state.currentVideo.id });
    }
  }
}

function startYouTubeTimeTracking() {
  if (ytTrackingInterval) clearInterval(ytTrackingInterval);
  ytTrackingInterval = setInterval(() => {
    if (!isYtReady || !ytPlayer || !ytPlayer.getCurrentTime) return;
    if (!state.currentVideo || !state.currentVideo.id.startsWith('youtube_')) return;

    const cur = ytPlayer.getCurrentTime();
    // Detect sudden manual seek jump (> 2.5s difference)
    if (lastYtLocalTime > 0 && Math.abs(cur - (lastYtLocalTime + 0.5)) > 2.5) {
      if (!state.isRemoteAction) {
        setSyncIndicator(true, 'Ajustando...');
        state.socket?.emit('video_action', {
          action: 'seek',
          time: cur
        });
        setTimeout(() => setSyncIndicator(false), 500);
      }
    }
    lastYtLocalTime = cur;
    saveCurrentVideoProgressThrottled();
  }, 500);
}

function stopYouTubeTimeTracking() {
  if (ytTrackingInterval) {
    clearInterval(ytTrackingInterval);
    ytTrackingInterval = null;
  }
}

function executeLoadYouTube(cleanId, startTime = 0, shouldPlay = true) {
  lastYtLocalTime = startTime || 0;
  setRemoteActionWindow(2500);

  try {
    if (shouldPlay) {
      ytPlayer.loadVideoById({
        videoId: cleanId,
        startSeconds: startTime || 0
      });
    } else {
      ytPlayer.cueVideoById({
        videoId: cleanId,
        startSeconds: startTime || 0
      });
    }
  } catch (err) {
    console.warn('Erro ao carregar vídeo no player do YouTube:', err);
  }
}

/* ==========================================================================
   Video Player Synchronization (Stored Files)
   ========================================================================== */

function showNoVideoOverlay() {
  if (isYtReady && ytPlayer && ytPlayer.pauseVideo) {
    try { ytPlayer.pauseVideo(); } catch (e) {}
  }
  stopYouTubeTimeTracking();
  if (elements.youtubePlayerContainer) {
    elements.youtubePlayerContainer.classList.add('hidden');
  }
  elements.player.style.display = '';
  elements.customPlayerControls.classList.remove('hidden');
  elements.noVideoOverlay.classList.add('active');
  elements.currentVideoTitle.textContent = 'Nenhum vídeo em reprodução';
  elements.currentVideoSub.textContent = 'Selecione ou envie um vídeo, ou inicie uma transmissão ao vivo.';
  elements.player.pause();
  elements.player.removeAttribute('src');
  elements.player.srcObject = null;
  state.currentVideo = null;
}

/* ==========================================================================
   Video Playback Progress Persistence (Resume from last position)
   ========================================================================== */

const RESUME_MIN_SECONDS = 5;
const RESUME_END_MARGIN_SECONDS = 5;
const RESUME_SAVE_INTERVAL_MS = 3000;
let lastProgressSaveAt = 0;

function getVideoProgressStorageKey() {
  const userId = state.user?.id || 'guest';
  return `viatube_video_progress_${userId}`;
}

function loadAllVideoProgress() {
  try {
    const raw = localStorage.getItem(getVideoProgressStorageKey());
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object') ? parsed : {};
  } catch (e) {
    return {};
  }
}

function persistAllVideoProgress(map) {
  try {
    const entries = Object.entries(map);
    if (entries.length > 200) {
      entries.sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0));
      map = Object.fromEntries(entries.slice(0, 200));
    }
    localStorage.setItem(getVideoProgressStorageKey(), JSON.stringify(map));
  } catch (e) {
    console.warn('Erro ao salvar progresso do vídeo:', e);
  }
}

function getSavedVideoProgress(videoId) {
  if (!videoId) return null;
  const map = loadAllVideoProgress();
  const entry = map[videoId];
  if (!entry || typeof entry.time !== 'number' || entry.time < RESUME_MIN_SECONDS) {
    return null;
  }
  return entry;
}

function updateVideoCardResumeBadge(videoId, time) {
  const card = document.querySelector(`.video-card-item[data-id="${CSS.escape(videoId)}"]`);
  if (!card) return;
  const badgesContainer = card.querySelector('.video-card-badges');
  if (!badgesContainer) return;

  const existing = badgesContainer.querySelector('.video-type-badge.resume');
  if (!time || time < RESUME_MIN_SECONDS) {
    if (existing) existing.remove();
    return;
  }

  const label = `<i class="fa-solid fa-clock-rotate-left"></i> ${formatTime(time)}`;
  if (existing) {
    existing.innerHTML = label;
  } else {
    const span = document.createElement('span');
    span.className = 'video-type-badge resume';
    span.title = 'Último ponto assistido';
    span.innerHTML = label;
    badgesContainer.appendChild(span);
  }
}

function saveVideoProgress(videoId, time, duration = 0, title = '') {
  if (!videoId || typeof time !== 'number' || !Number.isFinite(time)) return;

  if (time < RESUME_MIN_SECONDS) {
    return;
  }

  if (duration > 0 && (duration - time <= RESUME_END_MARGIN_SECONDS || (time / duration) >= 0.98)) {
    clearVideoProgress(videoId);
    return;
  }

  const map = loadAllVideoProgress();
  const roundedTime = Math.floor(time);
  map[videoId] = {
    time: roundedTime,
    duration: duration > 0 ? Math.floor(duration) : 0,
    updatedAt: Date.now(),
    title: title || map[videoId]?.title || ''
  };
  persistAllVideoProgress(map);
  updateVideoCardResumeBadge(videoId, roundedTime);
}

function clearVideoProgress(videoId) {
  if (!videoId) return;
  const map = loadAllVideoProgress();
  if (map[videoId]) {
    delete map[videoId];
    persistAllVideoProgress(map);
  }
  updateVideoCardResumeBadge(videoId, 0);
}

function saveCurrentVideoProgress() {
  if (!state.currentVideo || webrtcState.activeStream || webrtcState.isBroadcasting) return;

  const { id, title } = state.currentVideo;
  if (id.startsWith('youtube_')) {
    if (isYtReady && ytPlayer && typeof ytPlayer.getCurrentTime === 'function') {
      const cur = ytPlayer.getCurrentTime() || 0;
      const dur = typeof ytPlayer.getDuration === 'function' ? (ytPlayer.getDuration() || 0) : 0;
      saveVideoProgress(id, cur, dur, title);
    }
  } else if (elements.player && elements.player.src) {
    const cur = elements.player.currentTime || 0;
    const dur = Number.isFinite(elements.player.duration) ? elements.player.duration : 0;
    saveVideoProgress(id, cur, dur, title);
  }
}

function saveCurrentVideoProgressThrottled() {
  const now = Date.now();
  if (now - lastProgressSaveAt < RESUME_SAVE_INTERVAL_MS) return;
  lastProgressSaveAt = now;
  saveCurrentVideoProgress();
}

async function askResumeVideoTime(videoId, videoTitle) {
  const saved = getSavedVideoProgress(videoId);
  if (!saved || saved.time < RESUME_MIN_SECONDS) return 0;

  const formattedSaved = formatTime(saved.time);
  const formattedDuration = saved.duration > 0 ? ` / ${formatTime(saved.duration)}` : '';
  const resume = await customConfirm({
    title: 'Retomar reprodução?',
    message: `Você parou "${videoTitle || 'este vídeo'}" em ${formattedSaved}${formattedDuration}. Deseja retomar de onde parou?`,
    hint: 'Escolha "Começar do início" para assistir desde 00:00.',
    confirmText: `Retomar (${formattedSaved})`,
    cancelText: 'Começar do início',
    icon: 'fa-solid fa-clock-rotate-left',
    variant: 'info'
  });

  if (resume) {
    return saved.time;
  }
  clearVideoProgress(videoId);
  return 0;
}

window.addEventListener('beforeunload', saveCurrentVideoProgress);
window.addEventListener('pagehide', saveCurrentVideoProgress);

function loadVideo(videoId, videoTitle, startTime = 0, shouldPlay = false) {
  if (state.currentVideo && state.currentVideo.id !== videoId) {
    saveCurrentVideoProgress();
  }
  closeViewerLiveStream();

  state.currentVideo = { id: videoId, title: videoTitle || videoId };
  elements.noVideoOverlay.classList.remove('active');
  elements.currentVideoTitle.textContent = state.currentVideo.title;
  elements.currentVideoSub.textContent = `Reproduzindo na sala: ${state.roomId}`;

  document.querySelectorAll('.video-card-item').forEach(el => {
    el.classList.toggle('active-video', el.dataset.id === videoId);
  });

  // Handle YouTube Video
  if (videoId.startsWith('youtube_')) {
    const cleanYtId = videoId.replace(/^youtube_/, '');

    // Pause and reset HTML5 video player
    elements.player.pause();
    elements.player.removeAttribute('src');
    elements.player.srcObject = null;
    elements.player.style.display = 'none';
    elements.customPlayerControls.classList.add('hidden');

    // Show YouTube container
    if (elements.youtubePlayerContainer) {
      elements.youtubePlayerContainer.classList.remove('hidden');
    }

    ensureYouTubePlayer(cleanYtId, startTime, shouldPlay);
    return;
  }

  // Handle standard HTML5 video (local, gdrive, torrent)
  if (isYtReady && ytPlayer && ytPlayer.pauseVideo) {
    try { ytPlayer.pauseVideo(); } catch (e) {}
  }
  stopYouTubeTimeTracking();
  if (elements.youtubePlayerContainer) {
    elements.youtubePlayerContainer.classList.add('hidden');
  }
  elements.player.style.display = '';
  elements.customPlayerControls.classList.remove('hidden');

  let streamUrl = `/api/videos/${encodeURIComponent(videoId)}/stream?token=${encodeURIComponent(state.token)}`;
  if (startTime > 0) {
    streamUrl += `&startTime=${Math.floor(startTime)}`;
  }
  
  setRemoteActionWindow(2000);
  elements.player.srcObject = null;
  elements.player.src = streamUrl;

  elements.player.onerror = () => {
    const err = elements.player.error;
    console.error('Erro na tag de vídeo HTML5:', err);
    if (videoId.startsWith('gdrive_')) {
      showToast('Erro ao reproduzir Google Drive em tempo real. O arquivo pode requerer permissão pública ou cota excedida.', 'error', 6000);
    } else {
      showToast('Erro ao carregar vídeo. Verifique se o formato é suportado.', 'error');
    }
  };

  elements.player.onloadedmetadata = () => {
    if (startTime > 0) {
      try { elements.player.currentTime = startTime; } catch (e) {}
    }
    if (shouldPlay) {
      elements.player.play().catch(e => {
        console.warn('Auto-play impedido pelo navegador:', e.message);
        showToast('Clique no vídeo para liberar áudio e reprodução', 'info');
      });
    }
    setRemoteActionWindow(2000);
  };
}

function formatTime(seconds) {
  if (isNaN(seconds) || seconds === Infinity || seconds === undefined) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

function setupPlayer() {
  const player = elements.player;

  player.addEventListener('play', () => {
    if (webrtcState.activeStream || webrtcState.isBroadcasting) return;
    if (state.isRemoteAction) return;
    if (!state.currentVideo) return;

    setSyncIndicator(false, 'Reproduzindo');
    state.socket.emit('video_action', {
      action: 'play',
      time: player.currentTime
    });
  });

  player.addEventListener('pause', () => {
    saveCurrentVideoProgress();
    if (webrtcState.activeStream || webrtcState.isBroadcasting) return;
    if (state.isRemoteAction) return;
    if (!state.currentVideo) return;

    setSyncIndicator(false, 'Pausado');
    state.socket.emit('video_action', {
      action: 'pause',
      time: player.currentTime
    });
  });

  player.addEventListener('seeked', () => {
    saveCurrentVideoProgress();
    if (webrtcState.activeStream || webrtcState.isBroadcasting) return;
    if (state.isRemoteAction) return;
    if (!state.currentVideo) return;

    setSyncIndicator(true, 'Ajustando...');
    state.socket.emit('video_action', {
      action: 'seek',
      time: player.currentTime
    });
    setTimeout(() => setSyncIndicator(false), 500);
  });

  player.addEventListener('timeupdate', () => {
    if (!player.paused) {
      saveCurrentVideoProgressThrottled();
    }
  });

  player.addEventListener('ended', () => {
    if (state.currentVideo) {
      clearVideoProgress(state.currentVideo.id);
    }
    if (state.currentVideo && state.socket) {
      state.socket.emit('video_ended', { videoId: state.currentVideo.id });
    }
  });

  setupCustomControls();
}

function setupCustomControls() {
  const player = elements.player;
  const wrapper = elements.videoWrapper;
  const playBtn = elements.btnCustomPlay;
  const muteBtn = elements.btnCustomMute;
  const volumeSlider = elements.customVolumeSlider;
  const timeDisplay = elements.customTimeDisplay;
  const timelineContainer = elements.customTimelineContainer;
  const timelineProgress = elements.customTimelineProgress;
  const timelineBuffered = elements.customTimelineBuffered;
  const timelineThumb = elements.customTimelineThumb;
  const timelineTooltip = elements.customTimelineTooltip;
  const pulseEl = elements.centerPlayPulse;
  const resyncBtn = elements.btnCustomResync;

  let isDraggingTimeline = false;
  let controlsTimeout = null;

  // Pulse animation for play/pause
  const showCenterPulse = (isPlay) => {
    if (!pulseEl) return;
    pulseEl.innerHTML = isPlay ? '<i class="fa-solid fa-play"></i>' : '<i class="fa-solid fa-pause"></i>';
    pulseEl.classList.remove('hidden');
    pulseEl.style.animation = 'none';
    void pulseEl.offsetWidth; // Force reflow
    pulseEl.style.animation = 'centerPulseScale 0.45s ease-out forwards';
    setTimeout(() => {
      pulseEl.classList.add('hidden');
    }, 450);
  };

  // Toggle Play / Pause
  const togglePlayPause = () => {
    if (player.paused) {
      player.play().catch(e => console.warn('Play blocked:', e));
      showCenterPulse(true);
    } else {
      player.pause();
      showCenterPulse(false);
    }
    resetControlsTimer();
  };

  if (playBtn) {
    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePlayPause();
    });
  }

  if (elements.btnCustomPrev) {
    elements.btnCustomPrev.addEventListener('click', (e) => {
      e.stopPropagation();
      state.socket?.emit('playlist_prev');
    });
  }

  if (elements.btnCustomNext) {
    elements.btnCustomNext.addEventListener('click', (e) => {
      e.stopPropagation();
      state.socket?.emit('playlist_next');
    });
  }

  // Click on video body toggles play/pause or reveals controls
  player.addEventListener('click', (e) => {
    e.stopPropagation();
    if (wrapper && wrapper.classList.contains('controls-hidden')) {
      resetControlsTimer();
      triggerLandscapeChatMessages();
      return;
    }
    togglePlayPause();
  });

  // Update Play / Pause Icon
  player.addEventListener('play', () => {
    if (playBtn) playBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';
    resetControlsTimer();
  });

  player.addEventListener('pause', () => {
    if (playBtn) playBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
    if (wrapper) wrapper.classList.remove('controls-hidden');
    if (controlsTimeout) clearTimeout(controlsTimeout);
  });

  // Time & Progress Update
  const updateProgress = () => {
    if (!player.duration || isNaN(player.duration)) {
      if (webrtcState.activeStream && timeDisplay) {
        timeDisplay.innerHTML = '<span class="live-dot" style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#ef4444;margin-right:4px;"></span> AO VIVO';
      }
      return;
    }
    const current = player.currentTime || 0;
    const duration = player.duration || 0;
    const pct = Math.min(100, Math.max(0, (current / duration) * 100));

    if (!isDraggingTimeline) {
      if (timelineProgress) timelineProgress.style.width = `${pct}%`;
      if (timelineThumb) timelineThumb.style.left = `${pct}%`;
      if (timeDisplay) timeDisplay.textContent = `${formatTime(current)} / ${formatTime(duration)}`;
    }
  };

  player.addEventListener('timeupdate', updateProgress);

  // Buffered Range Update
  player.addEventListener('progress', () => {
    if (!player.duration) return;
    try {
      if (player.buffered && player.buffered.length > 0) {
        const bufEnd = player.buffered.end(player.buffered.length - 1);
        const bufPct = Math.min(100, (bufEnd / player.duration) * 100);
        if (timelineBuffered) timelineBuffered.style.width = `${bufPct}%`;
      }
    } catch (e) {}
  });

  // Scrubber calculation
  const getTimelineTimeFromEvent = (e) => {
    if (!timelineContainer || !player.duration) return 0;
    const rect = timelineContainer.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return pos * player.duration;
  };

  const updateScrubberVisual = (time) => {
    if (!player.duration) return;
    const pct = Math.min(100, Math.max(0, (time / player.duration) * 100));
    if (timelineProgress) timelineProgress.style.width = `${pct}%`;
    if (timelineThumb) timelineThumb.style.left = `${pct}%`;
    if (timeDisplay) timeDisplay.textContent = `${formatTime(time)} / ${formatTime(player.duration)}`;
    if (timelineTooltip) {
      timelineTooltip.style.left = `${pct}%`;
      timelineTooltip.textContent = formatTime(time);
    }
  };

  // Timeline Mouse / Touch Scrubbing
  if (timelineContainer) {
    const handleScrubStart = (e) => {
      if (webrtcState.activeStream) return;
      isDraggingTimeline = true;
      timelineContainer.classList.add('dragging');
      const time = getTimelineTimeFromEvent(e);
      updateScrubberVisual(time);
      resetControlsTimer();
    };

    const handleScrubMove = (e) => {
      if (!isDraggingTimeline && e.type !== 'mousemove') return;
      const time = getTimelineTimeFromEvent(e);
      if (isDraggingTimeline) {
        updateScrubberVisual(time);
        resetControlsTimer();
      } else if (e.type === 'mousemove' && player.duration) {
        const rect = timelineContainer.getBoundingClientRect();
        const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        if (timelineTooltip) {
          timelineTooltip.style.left = `${pos * 100}%`;
          timelineTooltip.textContent = formatTime(pos * player.duration);
        }
      }
    };

    const handleScrubEnd = (e) => {
      if (!isDraggingTimeline) return;
      isDraggingTimeline = false;
      timelineContainer.classList.remove('dragging');
      const time = getTimelineTimeFromEvent(e.changedTouches ? e.changedTouches[0] : e);
      if (!isNaN(time) && isFinite(time)) {
        seekLocalOrTranscoded(time);
      }
      resetControlsTimer();
    };

    timelineContainer.addEventListener('mousedown', handleScrubStart);
    window.addEventListener('mousemove', handleScrubMove);
    window.addEventListener('mouseup', handleScrubEnd);

    timelineContainer.addEventListener('touchstart', handleScrubStart, { passive: true });
    window.addEventListener('touchmove', handleScrubMove, { passive: true });
    window.addEventListener('touchend', handleScrubEnd, { passive: true });
  }

  // Volume & Mute
  const updateVolumeUI = () => {
    if (!muteBtn) return;
    const icon = muteBtn.querySelector('i');
    if (!icon) return;
    if (player.muted || player.volume === 0) {
      icon.className = 'fa-solid fa-volume-xmark';
    } else if (player.volume < 0.5) {
      icon.className = 'fa-solid fa-volume-low';
    } else {
      icon.className = 'fa-solid fa-volume-high';
    }
    if (volumeSlider) {
      volumeSlider.value = player.muted ? 0 : player.volume;
    }
  };

  if (muteBtn) {
    muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      player.muted = !player.muted;
      updateVolumeUI();
      resetControlsTimer();
    });
  }

  if (volumeSlider) {
    volumeSlider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      player.volume = val;
      player.muted = (val === 0);
      updateVolumeUI();
      resetControlsTimer();
    });
  }

  // Resync button inside controls
  if (resyncBtn) {
    resyncBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleResync();
    });
  }

  // Controls Auto-Hide
  function resetControlsTimer() {
    if (!wrapper) return;
    wrapper.classList.remove('controls-hidden');
    if (controlsTimeout) clearTimeout(controlsTimeout);

    if (!player.paused && !isDraggingTimeline) {
      controlsTimeout = setTimeout(() => {
        if (!player.paused && !isDraggingTimeline) {
          wrapper.classList.add('controls-hidden');
        }
      }, 3500);
    }
  }

  if (wrapper) {
    wrapper.addEventListener('mousemove', resetControlsTimer);
    wrapper.addEventListener('touchstart', resetControlsTimer, { passive: true });
    wrapper.addEventListener('pointermove', resetControlsTimer, { passive: true });
  }

  // Keyboard Shortcuts (desktop)
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || document.activeElement?.isContentEditable) return;

    if (e.code === 'Space' || e.key === 'k') {
      e.preventDefault();
      togglePlayPause();
    } else if (e.key === 'f') {
      e.preventDefault();
      const isFs = (document.fullscreenElement === wrapper || document.webkitFullscreenElement === wrapper);
      if (isFs) exitWrapperFullscreen();
      else requestWrapperFullscreen();
    } else if (e.key === 'm') {
      e.preventDefault();
      player.muted = !player.muted;
      updateVolumeUI();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      player.currentTime = Math.min(player.duration || Infinity, player.currentTime + 5);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      player.currentTime = Math.max(0, player.currentTime - 5);
    }
  });

  updateVolumeUI();
}

function handleResync() {
  if (!state.socket || !state.roomId) return;
  setSyncIndicator(true, 'Ressincronizando...');
  state.socket.emit('join_room', {
    roomId: state.roomId
  });
  showToast('Ressincronização solicitada!', 'info', 2000);
  setTimeout(() => setSyncIndicator(false), 800);
}

function seekLocalOrTranscoded(time) {
  if (state.currentVideo && state.currentVideo.id.startsWith('youtube_')) {
    if (ytPlayer && ytPlayer.seekTo) {
      setRemoteActionWindow(1500);
      ytPlayer.seekTo(time, true);
    }
    return;
  }

  const player = elements.player;
  if (!player || !state.currentVideo) return;

  // Check if native seek is supported or within buffered range
  let canSeekNatively = false;
  try {
    if (player.seekable && player.seekable.length > 0) {
      for (let i = 0; i < player.seekable.length; i++) {
        if (time >= player.seekable.start(i) && time <= player.seekable.end(i)) {
          canSeekNatively = true;
          break;
        }
      }
    }
  } catch (e) {}

  // If live chunked transcoded stream (not seekable via range) and outside buffered range
  if (!canSeekNatively && (player.duration === Infinity || isNaN(player.duration))) {
    setRemoteActionWindow(2500);
    const wasPlaying = !player.paused;
    const streamUrl = `/api/videos/${encodeURIComponent(state.currentVideo.id)}/stream?token=${encodeURIComponent(state.token)}&startTime=${Math.floor(time)}`;
    player.src = streamUrl;
    player.onloadedmetadata = () => {
      try { player.currentTime = time; } catch (e) {}
      if (wasPlaying) player.play().catch(console.warn);
    };
    return;
  }

  try {
    player.currentTime = time;
  } catch (e) {
    console.warn('Erro ao ajustar currentTime:', e.message);
  }
}

function handleRemoteVideoAction(data) {
  // YouTube remote synchronization
  if (state.currentVideo && state.currentVideo.id.startsWith('youtube_')) {
    if (!isYtReady || !ytPlayer) return;

    if (data.action === 'play') {
      const cur = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
      const diff = Math.abs(cur - data.time);
      if (diff > DRIFT_TOLERANCE_SECONDS) {
        setRemoteActionWindow(1500);
        ytPlayer.seekTo(data.time, true);
      } else {
        setRemoteActionWindow(600);
      }
      ytPlayer.playVideo();
      setSyncIndicator(false, 'Reproduzindo');
    } else if (data.action === 'pause') {
      ytPlayer.pauseVideo();
      const cur = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
      const diff = Math.abs(cur - data.time);
      if (diff > DRIFT_TOLERANCE_SECONDS) {
        setRemoteActionWindow(1500);
        ytPlayer.seekTo(data.time, true);
      } else {
        setRemoteActionWindow(600);
      }
      setSyncIndicator(false, 'Pausado');
    } else if (data.action === 'seek') {
      const cur = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
      const diff = Math.abs(cur - data.time);
      if (diff > DRIFT_TOLERANCE_SECONDS) {
        setRemoteActionWindow(1500);
        ytPlayer.seekTo(data.time, true);
        setSyncIndicator(true, 'Sincronizando...');
        setTimeout(() => setSyncIndicator(false), 600);
      }
    }
    return;
  }

  const player = elements.player;

  if (data.action === 'play') {
    const diff = Math.abs(player.currentTime - data.time);
    // Se a diferença for superior à tolerância de 5s, sincroniza a posição exata
    if (diff > DRIFT_TOLERANCE_SECONDS) {
      setRemoteActionWindow(1500);
      seekLocalOrTranscoded(data.time);
    } else {
      setRemoteActionWindow(600);
    }
    player.play().catch(console.warn);
    setSyncIndicator(false, 'Reproduzindo');
  } else if (data.action === 'pause') {
    player.pause();
    const diff = Math.abs(player.currentTime - data.time);
    // Só força o tempo de pausa se a diferença exceder os 5s de tolerância
    if (diff > DRIFT_TOLERANCE_SECONDS) {
      setRemoteActionWindow(1500);
      seekLocalOrTranscoded(data.time);
    } else {
      setRemoteActionWindow(600);
    }
    setSyncIndicator(false, 'Pausado');
  } else if (data.action === 'seek') {
    const diff = Math.abs(player.currentTime - data.time);
    // Para seeks remotos, aplica se a diferença for maior que a tolerância de 5s
    if (diff > DRIFT_TOLERANCE_SECONDS) {
      setRemoteActionWindow(1500);
      seekLocalOrTranscoded(data.time);
      setSyncIndicator(true, 'Sincronizando...');
      setTimeout(() => setSyncIndicator(false), 600);
    }
  }
}

/* ==========================================================================
   Chat & User List Functions
   ========================================================================== */

function appendChatMessage(msg) {
  const isMine = state.user && (msg.sender === state.user.name);
  const time = new Date(msg.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  if (msg.isSystem) {
    const sysDiv = document.createElement('div');
    sysDiv.className = 'chat-system-notice';
    sysDiv.textContent = msg.text;
    elements.chatMessages.appendChild(sysDiv);
  } else {
    // Keep in recent messages cache
    if (!state.recentMessages) state.recentMessages = [];
    state.recentMessages.push(msg);
    if (state.recentMessages.length > 20) state.recentMessages.shift();

    // Show floating transparent message over video in mobile landscape
    showLandscapeChatMessage(msg);

    const bubble = document.createElement('div');
    bubble.className = `chat-bubble ${isMine ? 'mine' : ''}`;
    
    const avatarHtml = msg.picture 
      ? `<img src="${escapeHtml(msg.picture)}" class="chat-sender-avatar" alt="" />`
      : '';

    bubble.innerHTML = `
      <div class="chat-sender-info">
        ${avatarHtml}
        <span style="color: ${msg.color || '#fff'}">${escapeHtml(msg.sender)}</span>
        <span class="chat-timestamp">${time}</span>
      </div>
      <div class="chat-bubble-text">${escapeHtml(msg.text)}</div>
    `;
    elements.chatMessages.appendChild(bubble);
  }

  elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}

// Display floating transparent chat message on landscape fullscreen
function showLandscapeChatMessage(msg) {
  if (!msg || msg.isSystem) return;
  const isFs = (document.fullscreenElement === (elements.videoWrapper || document.getElementById('videoWrapper'))) ||
               (document.webkitFullscreenElement === (elements.videoWrapper || document.getElementById('videoWrapper'))) ||
               document.body.classList.contains('is-true-fullscreen') ||
               document.body.classList.contains('is-phone-landscape');
  if (!isFs) return;
  const overlay = elements.landscapeChatOverlay || document.getElementById('landscapeChatOverlay');
  if (!overlay) return;

  const item = document.createElement('div');
  item.className = 'landscape-chat-item';
  item.innerHTML = `
    <span class="landscape-chat-sender" style="color: ${msg.color || '#818cf8'}">${escapeHtml(msg.sender)}</span>
    <span class="landscape-chat-text">${escapeHtml(msg.text)}</span>
  `;

  overlay.appendChild(item);

  // Keep max 4 floating items visible
  while (overlay.children.length > 4) {
    overlay.removeChild(overlay.firstChild);
  }

  // Fade out smoothly after 5.5 seconds
  setTimeout(() => {
    item.classList.add('fade-out');
    setTimeout(() => {
      if (item.parentElement) {
        item.remove();
      }
    }, 800);
  }, 5500);
}

function updateUsersList(users) {
  state.users = users;
  elements.onlineCount.textContent = users.length;
  elements.usersList.innerHTML = '';

  users.forEach(u => {
    const isMe = state.user && (u.username === state.user.name);
    if (isMe && u.color) {
      state.userColor = u.color;
      elements.userAvatarDot.style.backgroundColor = u.color;
    }

    const row = document.createElement('div');
    row.className = 'user-row';
    const avatarHtml = u.picture 
      ? `<img src="${escapeHtml(u.picture)}" class="user-avatar-small" alt="" />`
      : `<span class="user-status-dot"></span>`;

    row.innerHTML = `
      ${avatarHtml}
      <span style="color: ${u.color || '#fff'}; font-weight: ${isMe ? 'bold' : 'normal'}">
        ${escapeHtml(u.username)} ${isMe ? '(Você)' : ''}
      </span>
    `;
    elements.usersList.appendChild(row);
  });
}

function escapeHtml(text) {
  if (!text) return '';
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return String(text).replace(/[&<>"']/g, m => map[m]);
}

/* ==========================================================================
   Video Library Management
   ========================================================================== */

async function fetchVideoLibrary() {
  try {
    elements.videoList.innerHTML = `
      <div class="loading-spinner">
        <i class="fa-solid fa-spinner fa-spin"></i> Carregando vídeos...
      </div>`;

    const res = await fetch('/api/videos', {
      headers: { 'Authorization': `Bearer ${state.token}` }
    });
    
    if (res.status === 401) {
      logout();
      return;
    }
    
    if (!res.ok) throw new Error('Falha ao carregar lista de vídeos');
    
    const videos = await res.json();
    state.videos = videos;
    elements.videoCountBadge.textContent = videos.length;
    renderVideoList(videos);
  } catch (error) {
    console.error('Erro ao buscar vídeos:', error);
    elements.videoList.innerHTML = `
      <div style="padding: 1rem; color: var(--danger); text-align: center;">
        <i class="fa-solid fa-triangle-exclamation"></i> Erro ao carregar vídeos do servidor.
      </div>`;
  }
}

function renderVideoList(videos) {
  if (videos.length === 0) {
    elements.videoList.innerHTML = `
      <div style="padding: 2rem 1rem; text-align: center; color: var(--text-dim);">
        <i class="fa-solid fa-film" style="font-size: 2rem; margin-bottom: 0.5rem; display: block;"></i>
        Nenhum vídeo disponível ainda.<br>Clique em <strong>Enviar Vídeo</strong> para começar!
      </div>`;
    return;
  }

  elements.videoList.innerHTML = '';
  videos.forEach(v => {
    const isGdrive = v.type === 'gdrive';
    const isTorrent = v.type === 'torrent';
    const isYoutube = v.type === 'youtube';
    const isDownloaded = Boolean(v.isDownloaded);
    const card = document.createElement('div');
    card.className = `video-card-item ${state.currentVideo?.id === v.id ? 'active-video' : ''}`;
    card.dataset.id = v.id;

    // Badges
    let badgesHtml = '';
    if (isGdrive) {
      badgesHtml = `
        <span class="video-type-badge gdrive"><i class="fa-brands fa-google-drive"></i> Drive</span>
        ${isDownloaded ? '<span class="video-type-badge downloaded"><i class="fa-solid fa-check"></i> Baixado</span>' : ''}
      `;
    } else if (isTorrent) {
      badgesHtml = `
        <span class="video-type-badge torrent"><i class="fa-solid fa-memory"></i> Torrent (RAM)</span>
      `;
    } else if (isYoutube) {
      badgesHtml = `
        <span class="video-type-badge youtube"><i class="fa-brands fa-youtube"></i> YouTube</span>
      `;
    }

    const savedProgress = getSavedVideoProgress(v.id);
    if (savedProgress) {
      badgesHtml += `
        <span class="video-type-badge resume" title="Último ponto assistido"><i class="fa-solid fa-clock-rotate-left"></i> ${formatTime(savedProgress.time)}</span>
      `;
    }

    // Visual Icon / Thumbnail
    let iconClass = 'fa-circle-play';
    let iconStyle = '';
    let visualHtml = '';

    if (isGdrive) {
      iconClass = 'fa-brands fa-google-drive';
      iconStyle = 'style="color: #60a5fa;"';
      visualHtml = `<i class="${iconClass} video-card-icon" ${iconStyle}></i>`;
    } else if (isTorrent) {
      iconClass = 'fa-solid fa-magnet';
      iconStyle = 'style="color: #c084fc;"';
      visualHtml = `<i class="${iconClass} video-card-icon" ${iconStyle}></i>`;
    } else if (isYoutube) {
      iconClass = 'fa-brands fa-youtube';
      iconStyle = 'style="color: #ef4444;"';
      if (v.thumbnail) {
        visualHtml = `<img src="${escapeHtml(v.thumbnail)}" class="video-card-thumb" alt="" />`;
      } else {
        visualHtml = `<i class="${iconClass} video-card-icon" ${iconStyle}></i>`;
      }
    } else {
      visualHtml = `<i class="${iconClass} video-card-icon" ${iconStyle}></i>`;
    }

    // Download button for cloud-only Google Drive video
    let downloadBtnHtml = '';
    if (isGdrive && !isDownloaded) {
      downloadBtnHtml = `
        <button class="btn btn-outline btn-sm download-gdrive-btn" title="Baixar cópia no servidor para máxima estabilidade">
          <i class="fa-solid fa-cloud-arrow-down"></i> Baixar no Servidor
        </button>
      `;
    }

    card.innerHTML = `
      <div class="video-card-top">
        ${visualHtml}
        <div class="video-card-details">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.4rem;">
            <div class="video-card-title" title="${escapeHtml(v.title)}">${escapeHtml(v.title)}</div>
            <div class="video-card-badges" style="display: flex; gap: 0.3rem; flex-wrap: wrap; justify-content: flex-end;">${badgesHtml}</div>
          </div>
          <div class="video-card-meta">
            <span><i class="${isTorrent ? 'fa-solid fa-memory' : (isYoutube ? 'fa-brands fa-youtube' : (isGdrive && !isDownloaded ? 'fa-solid fa-cloud' : 'fa-solid fa-hard-drive'))}"></i> ${v.formattedSize}</span>
            <span><i class="fa-solid fa-calendar"></i> ${new Date(v.createdAt).toLocaleDateString()}</span>
          </div>
        </div>
      </div>
      <div class="video-card-actions">
        <button class="btn btn-secondary btn-sm play-video-btn" title="Reproduzir na sala para todos">
          <i class="fa-solid fa-play"></i> Tocar na Sala
        </button>
        <button class="btn btn-outline btn-sm add-to-playlist-btn" title="Adicionar à playlist">
          <i class="fa-solid fa-folder-plus"></i> Playlist
        </button>
        ${downloadBtnHtml}
        <button class="icon-btn delete-video-btn" title="Remover vídeo">
          <i class="fa-solid fa-trash"></i>
        </button>
      </div>
    `;

    card.querySelector('.play-video-btn').addEventListener('click', async () => {
      const startTime = await askResumeVideoTime(v.id, v.title);
      state.socket.emit('change_video', {
        videoId: v.id,
        videoTitle: v.title,
        startTime
      });
      showToast(
        startTime > 0
          ? `Retomando "${v.title}" em ${formatTime(startTime)} para todos`
          : `Iniciando "${v.title}" para todos`,
        'success'
      );
    });

    const addToPlBtn = card.querySelector('.add-to-playlist-btn');
    if (addToPlBtn) {
      addToPlBtn.addEventListener('click', () => {
        openAddToPlaylistModal(v);
      });
    }

    if (isGdrive && !isDownloaded) {
      const dlBtn = card.querySelector('.download-gdrive-btn');
      if (dlBtn) {
        dlBtn.addEventListener('click', async () => {
          dlBtn.disabled = true;
          dlBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Baixando...';
          try {
            const res = await fetch(`/api/videos/gdrive/${encodeURIComponent(v.id)}/download`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${state.token}` }
            });
            if (res.ok) {
              showToast(`Download de "${v.title}" iniciado no servidor!`, 'info');
              trackDownloadProgress(v.fileId, dlBtn);
            } else {
              const errData = await res.json().catch(() => ({}));
              showToast(errData.error || 'Erro ao iniciar download', 'error');
              dlBtn.disabled = false;
              dlBtn.innerHTML = '<i class="fa-solid fa-cloud-arrow-down"></i> Baixar no Servidor';
            }
          } catch (err) {
            showToast('Erro ao comunicar com o servidor', 'error');
            dlBtn.disabled = false;
            dlBtn.innerHTML = '<i class="fa-solid fa-cloud-arrow-down"></i> Baixar no Servidor';
          }
        });
      }
    }

    card.querySelector('.delete-video-btn').addEventListener('click', async () => {
      const confirmed = await customConfirm({
        title: 'Remover Vídeo',
        message: `Deseja realmente remover o vídeo "${v.title}"?`,
        hint: 'O vídeo será excluído da biblioteca do servidor e esta ação não poderá ser desfeita.',
        confirmText: 'Remover Vídeo',
        cancelText: 'Cancelar',
        danger: true,
        variant: 'danger',
        icon: 'fa-solid fa-trash-can'
      });
      if (!confirmed) return;

      try {
        const delRes = await fetch(`/api/videos/${encodeURIComponent(v.id)}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${state.token}` }
        });
        if (delRes.ok) {
          showToast('Vídeo removido com sucesso', 'info');
          if (state.currentVideo?.id === v.id) {
            showNoVideoOverlay();
          }
          fetchVideoLibrary();
        } else {
          showToast('Não foi possível remover o vídeo', 'error');
        }
      } catch (err) {
        showToast('Erro ao comunicar com o servidor', 'error');
      }
    });

    elements.videoList.appendChild(card);
  });
}

/**
 * Tracks background Google Drive download progress and updates button / library
 */
function trackDownloadProgress(fileId, buttonEl) {
  const pollInterval = setInterval(async () => {
    try {
      const res = await fetch('/api/videos/gdrive/download-status', {
        headers: { 'Authorization': `Bearer ${state.token}` }
      });
      if (!res.ok) return;
      const statusMap = await res.json();
      const item = statusMap[fileId];

      if (!item) return;

      if (item.status === 'downloading') {
        if (buttonEl) {
          buttonEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${item.percent}%`;
        }
      } else if (item.status === 'completed') {
        clearInterval(pollInterval);
        showToast(`Download concluído: "${item.title || 'Vídeo'}" agora está salvo localmente!`, 'success');
        fetchVideoLibrary();
      } else if (item.status === 'error') {
        clearInterval(pollInterval);
        showToast(`Erro no download: ${item.error || 'Falha desconhecida'}`, 'error');
        if (buttonEl) {
          buttonEl.disabled = false;
          buttonEl.innerHTML = '<i class="fa-solid fa-cloud-arrow-down"></i> Baixar no Servidor';
        }
      }
    } catch (e) {
      // transient network error, retry next poll
    }
  }, 2000);
}

/* ==========================================================================
   Playlist Management & Synchronization
   ========================================================================== */

async function fetchPlaylists() {
  if (!state.token) return;

  try {
    const res = await fetch('/api/playlists', {
      headers: { 'Authorization': `Bearer ${state.token}` }
    });

    if (res.status === 401) {
      logout();
      return;
    }

    if (!res.ok) throw new Error('Falha ao carregar playlists');

    const playlists = await res.json();
    state.playlists = playlists;

    if (elements.playlistCountBadge) {
      elements.playlistCountBadge.textContent = playlists.length;
    }

    renderPlaylistsList();

    if (state.currentDetailPlaylistId) {
      const activePl = playlists.find(p => p.id === state.currentDetailPlaylistId);
      if (activePl) {
        renderPlaylistDetailView(activePl);
      } else {
        closePlaylistDetail();
      }
    }
  } catch (err) {
    console.error('Erro ao buscar playlists:', err);
    if (elements.playlistsList) {
      elements.playlistsList.innerHTML = `
        <div style="padding: 1rem; color: var(--danger); text-align: center;">
          <i class="fa-solid fa-triangle-exclamation"></i> Erro ao carregar playlists do servidor.
        </div>`;
    }
  }
}

function renderPlaylistsList() {
  if (!elements.playlistsList) return;

  if (!state.playlists || state.playlists.length === 0) {
    elements.playlistsList.innerHTML = `
      <div style="padding: 2.5rem 1rem; text-align: center; color: var(--text-dim);">
        <i class="fa-solid fa-list-ul" style="font-size: 2.2rem; margin-bottom: 0.6rem; display: block; color: var(--text-muted);"></i>
        <strong>Nenhuma playlist criada ainda.</strong><br>
        <span style="font-size: 0.8rem; display: inline-block; margin-top: 0.3rem;">
          Crie uma playlist para organizar e assistir a vários vídeos em sequência com os amigos!
        </span>
      </div>`;
    return;
  }

  elements.playlistsList.innerHTML = '';

  state.playlists.forEach(pl => {
    const card = document.createElement('div');
    card.className = 'playlist-card-item';
    if (state.activePlaylist && state.activePlaylist.id === pl.id) {
      card.classList.add('active-playlist-card');
    }

    const itemsCount = pl.items ? pl.items.length : 0;
    const isPlayingThis = state.activePlaylist && state.activePlaylist.id === pl.id;

    card.innerHTML = `
      <div class="playlist-card-top">
        <div class="playlist-card-icon-wrap">
          <i class="fa-solid ${isPlayingThis ? 'fa-circle-play fa-fade' : 'fa-list-ul'}"></i>
        </div>
        <div class="playlist-card-info">
          <div class="playlist-card-title" title="${escapeHtml(pl.title)}">${escapeHtml(pl.title)}</div>
          ${pl.description ? `<div class="playlist-card-desc" title="${escapeHtml(pl.description)}">${escapeHtml(pl.description)}</div>` : ''}
          <div class="playlist-card-meta">
            <span><i class="fa-solid fa-film"></i> ${itemsCount} ${itemsCount === 1 ? 'vídeo' : 'vídeos'}</span>
            <span><i class="fa-solid fa-user"></i> ${escapeHtml(pl.createdBy?.name || 'Usuário')}</span>
          </div>
        </div>
      </div>
      <div class="playlist-card-actions">
        <button class="btn btn-secondary btn-sm play-playlist-btn" ${itemsCount === 0 ? 'disabled' : ''} title="${itemsCount === 0 ? 'Adicione vídeos para reproduzir' : 'Reproduzir playlist na sala'}">
          <i class="fa-solid fa-play"></i> Tocar na Sala
        </button>
        <button class="btn btn-outline btn-sm view-playlist-btn" title="Ver vídeos e gerenciar playlist">
          <i class="fa-solid fa-eye"></i> Ver Vídeos
        </button>
        <button class="icon-btn delete-playlist-btn" title="Excluir playlist">
          <i class="fa-solid fa-trash"></i>
        </button>
      </div>
    `;

    card.querySelector('.play-playlist-btn').addEventListener('click', () => {
      startPlaylistInRoom(pl.id, 0);
    });

    card.querySelector('.view-playlist-btn').addEventListener('click', () => {
      openPlaylistDetail(pl.id);
    });

    card.querySelector('.delete-playlist-btn').addEventListener('click', () => {
      deletePlaylistPrompt(pl);
    });

    elements.playlistsList.appendChild(card);
  });
}

function openPlaylistDetail(playlistId) {
  state.currentDetailPlaylistId = playlistId;
  const pl = state.playlists.find(p => p.id === playlistId);
  if (!pl) return;

  if (elements.playlistsMainView) elements.playlistsMainView.classList.add('hidden');
  if (elements.playlistDetailView) elements.playlistDetailView.classList.remove('hidden');

  renderPlaylistDetailView(pl);
}

function closePlaylistDetail() {
  state.currentDetailPlaylistId = null;
  if (elements.playlistDetailView) elements.playlistDetailView.classList.add('hidden');
  if (elements.playlistsMainView) elements.playlistsMainView.classList.remove('hidden');
}

function renderPlaylistDetailView(pl) {
  if (!elements.playlistDetailView) return;

  elements.detailPlaylistTitle.textContent = pl.title;
  const count = pl.items ? pl.items.length : 0;
  elements.detailPlaylistMeta.textContent = `${count} ${count === 1 ? 'vídeo' : 'vídeos'}${pl.description ? ' • ' + pl.description : ''}`;

  if (elements.btnPlayFullPlaylist) {
    elements.btnPlayFullPlaylist.disabled = count === 0;
  }

  const listEl = elements.playlistItemsList;
  listEl.innerHTML = '';

  if (!pl.items || pl.items.length === 0) {
    listEl.innerHTML = `
      <div style="padding: 2.5rem 1rem; text-align: center; color: var(--text-dim);">
        <i class="fa-solid fa-film" style="font-size: 2rem; margin-bottom: 0.5rem; display: block; color: var(--text-muted);"></i>
        Esta playlist ainda não tem nenhum vídeo.<br>
        <button class="btn btn-primary btn-sm" id="btnEmptyAddVideos" style="margin-top: 0.75rem;">
          <i class="fa-solid fa-plus"></i> Adicionar Vídeos
        </button>
      </div>`;
    const emptyBtn = listEl.querySelector('#btnEmptyAddVideos');
    if (emptyBtn) emptyBtn.addEventListener('click', openPickVideosModal);
    return;
  }

  pl.items.forEach((item, index) => {
    const isPlayingThis = state.activePlaylist && state.activePlaylist.id === pl.id && state.activePlaylist.currentIndex === index;
    const isYoutube = item.type === 'youtube' || (item.videoId && item.videoId.startsWith('youtube_'));
    const isGdrive = item.type === 'gdrive' || (item.videoId && item.videoId.startsWith('gdrive_'));
    const isTorrent = item.type === 'torrent' || (item.videoId && item.videoId.startsWith('torrent_'));

    let visualHtml = '';
    if (isYoutube && item.thumbnail) {
      visualHtml = `<img src="${escapeHtml(item.thumbnail)}" class="playlist-item-thumb" alt="" />`;
    } else if (isGdrive) {
      visualHtml = `<div class="playlist-item-icon" style="color: #60a5fa;"><i class="fa-brands fa-google-drive"></i></div>`;
    } else if (isTorrent) {
      visualHtml = `<div class="playlist-item-icon" style="color: #c084fc;"><i class="fa-solid fa-magnet"></i></div>`;
    } else if (isYoutube) {
      visualHtml = `<div class="playlist-item-icon" style="color: #ef4444;"><i class="fa-brands fa-youtube"></i></div>`;
    } else {
      visualHtml = `<div class="playlist-item-icon"><i class="fa-solid fa-film"></i></div>`;
    }

    const row = document.createElement('div');
    row.className = 'playlist-item-row';
    if (isPlayingThis) {
      row.classList.add('current-playing-row');
    }

    row.innerHTML = `
      <span class="item-index-badge">${isPlayingThis ? '<i class="fa-solid fa-volume-high"></i>' : index + 1}</span>
      ${visualHtml}
      <div class="playlist-item-details">
        <div class="playlist-item-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
        <div class="playlist-item-meta">
          <span>${isYoutube ? 'YouTube' : (isGdrive ? 'Google Drive' : (isTorrent ? 'Torrent' : 'Local'))}</span>
          ${item.author ? `<span>• ${escapeHtml(item.author)}</span>` : ''}
          ${item.formattedSize ? `<span>• ${escapeHtml(item.formattedSize)}</span>` : ''}
        </div>
      </div>
      <div class="playlist-item-actions">
        <button class="icon-btn play-item-btn" title="Tocar a partir deste vídeo">
          <i class="fa-solid fa-play"></i>
        </button>
        <button class="icon-btn move-up-btn" ${index === 0 ? 'disabled style="opacity: 0.3;"' : ''} title="Mover para cima">
          <i class="fa-solid fa-arrow-up"></i>
        </button>
        <button class="icon-btn move-down-btn" ${index === pl.items.length - 1 ? 'disabled style="opacity: 0.3;"' : ''} title="Mover para baixo">
          <i class="fa-solid fa-arrow-down"></i>
        </button>
        <button class="icon-btn remove-item-btn" title="Remover da playlist">
          <i class="fa-solid fa-trash"></i>
        </button>
      </div>
    `;

    row.querySelector('.play-item-btn').addEventListener('click', () => {
      startPlaylistInRoom(pl.id, index);
    });

    if (index > 0) {
      row.querySelector('.move-up-btn').addEventListener('click', () => {
        reorderPlaylistItem(pl.id, index, -1);
      });
    }

    if (index < pl.items.length - 1) {
      row.querySelector('.move-down-btn').addEventListener('click', () => {
        reorderPlaylistItem(pl.id, index, 1);
      });
    }

    row.querySelector('.remove-item-btn').addEventListener('click', () => {
      removePlaylistItemPrompt(pl.id, item);
    });

    listEl.appendChild(row);
  });
}

async function startPlaylistInRoom(playlistId, startIndex = 0) {
  if (!state.socket) {
    showToast('Conectando ao servidor...', 'info');
    return;
  }

  let startTime = 0;
  const pl = state.playlists.find(p => p.id === playlistId);
  const targetItem = pl && pl.items ? pl.items[startIndex] : null;
  if (targetItem && targetItem.videoId) {
    startTime = await askResumeVideoTime(targetItem.videoId, targetItem.title);
  }

  state.socket.emit('start_playlist', {
    playlistId,
    startIndex,
    startTime
  });
}

function updatePlaylistState(activePlaylist) {
  state.activePlaylist = activePlaylist;

  if (activePlaylist && activePlaylist.items && activePlaylist.items.length > 0) {
    if (elements.playlistPlayingBanner) {
      elements.playlistPlayingBanner.classList.remove('hidden');
    }
    if (elements.playlistBannerTitle) {
      elements.playlistBannerTitle.textContent = activePlaylist.title;
    }
    if (elements.playlistBannerCounter) {
      elements.playlistBannerCounter.textContent = `${activePlaylist.currentIndex + 1} / ${activePlaylist.totalItems}`;
    }

    // Prev / Next button states
    const isFirst = activePlaylist.currentIndex <= 0;
    const isLast = activePlaylist.currentIndex >= activePlaylist.totalItems - 1;

    if (elements.btnPlaylistPrev) elements.btnPlaylistPrev.disabled = isFirst;
    if (elements.btnPlaylistNext) elements.btnPlaylistNext.disabled = isLast;

    if (elements.btnCustomPrev) {
      elements.btnCustomPrev.classList.remove('hidden');
      elements.btnCustomPrev.disabled = isFirst;
    }
    if (elements.btnCustomNext) {
      elements.btnCustomNext.classList.remove('hidden');
      elements.btnCustomNext.disabled = isLast;
    }
  } else {
    if (elements.playlistPlayingBanner) {
      elements.playlistPlayingBanner.classList.add('hidden');
    }
    if (elements.btnCustomPrev) elements.btnCustomPrev.classList.add('hidden');
    if (elements.btnCustomNext) elements.btnCustomNext.classList.add('hidden');
  }

  // Refresh visible list elements to update active indicators
  if (elements.playlistsMainView && !elements.playlistsMainView.classList.contains('hidden')) {
    renderPlaylistsList();
  }
  if (state.currentDetailPlaylistId && elements.playlistDetailView && !elements.playlistDetailView.classList.contains('hidden')) {
    const pl = state.playlists.find(p => p.id === state.currentDetailPlaylistId);
    if (pl) renderPlaylistDetailView(pl);
  }
}

async function deletePlaylistPrompt(pl) {
  const confirmed = await customConfirm({
    title: 'Excluir Playlist',
    message: `Deseja realmente excluir a playlist "${pl.title}"?`,
    hint: 'Os vídeos continuarão disponíveis na sala, apenas a playlist será removida.',
    confirmText: 'Excluir Playlist',
    cancelText: 'Cancelar',
    danger: true,
    variant: 'danger',
    icon: 'fa-solid fa-trash-can'
  });
  if (!confirmed) return;

  try {
    const res = await fetch(`/api/playlists/${encodeURIComponent(pl.id)}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${state.token}` }
    });

    if (res.ok) {
      showToast('Playlist excluída com sucesso!', 'info');
      if (state.activePlaylist && state.activePlaylist.id === pl.id) {
        state.socket?.emit('stop_playlist');
      }
      if (state.currentDetailPlaylistId === pl.id) {
        closePlaylistDetail();
      }
      fetchPlaylists();
    } else {
      showToast('Não foi possível excluir a playlist', 'error');
    }
  } catch (err) {
    showToast('Erro ao comunicar com o servidor', 'error');
  }
}

async function reorderPlaylistItem(playlistId, fromIndex, direction) {
  const pl = state.playlists.find(p => p.id === playlistId);
  if (!pl || !pl.items) return;

  const toIndex = fromIndex + direction;
  if (toIndex < 0 || toIndex >= pl.items.length) return;

  const itemIds = pl.items.map(it => it.id);
  const temp = itemIds[fromIndex];
  itemIds[fromIndex] = itemIds[toIndex];
  itemIds[toIndex] = temp;

  try {
    const res = await fetch(`/api/playlists/${encodeURIComponent(playlistId)}/items/reorder`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${state.token}`
      },
      body: JSON.stringify({ itemIds })
    });

    if (res.ok) {
      fetchPlaylists();
    } else {
      showToast('Erro ao reordenar playlist', 'error');
    }
  } catch (err) {
    showToast('Erro ao comunicar com o servidor', 'error');
  }
}

async function removePlaylistItemPrompt(playlistId, item) {
  const confirmed = await customConfirm({
    title: 'Remover da Playlist',
    message: `Deseja remover "${item.title}" desta playlist?`,
    confirmText: 'Remover',
    cancelText: 'Cancelar',
    variant: 'danger',
    icon: 'fa-solid fa-trash'
  });
  if (!confirmed) return;

  try {
    const res = await fetch(`/api/playlists/${encodeURIComponent(playlistId)}/items/${encodeURIComponent(item.id)}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${state.token}` }
    });

    if (res.ok) {
      showToast('Vídeo removido da playlist', 'info');
      fetchPlaylists();
    } else {
      showToast('Erro ao remover vídeo da playlist', 'error');
    }
  } catch (err) {
    showToast('Erro ao comunicar com o servidor', 'error');
  }
}

function openAddToPlaylistModal(video) {
  state.videoToAddToPlaylist = video;
  if (elements.addToPlaylistVideoTitle) {
    elements.addToPlaylistVideoTitle.textContent = video.title;
  }

  const container = elements.addToPlaylistOptions;
  if (container) {
    container.innerHTML = '';

    if (!state.playlists || state.playlists.length === 0) {
      container.innerHTML = `
        <div style="padding: 1rem; text-align: center; color: var(--text-dim); font-size: 0.85rem;">
          Nenhuma playlist criada ainda. Crie uma abaixo:
        </div>`;
    } else {
      state.playlists.forEach(pl => {
        const alreadyIn = pl.items && pl.items.some(it => it.videoId === video.id);
        const row = document.createElement('div');
        row.className = 'add-playlist-option-row';

        row.innerHTML = `
          <div class="add-playlist-option-info">
            <div class="add-playlist-option-title">${escapeHtml(pl.title)}</div>
            <div class="add-playlist-option-count">${pl.items ? pl.items.length : 0} vídeos</div>
          </div>
          <button type="button" class="btn btn-sm ${alreadyIn ? 'btn-outline' : 'btn-primary'} add-item-btn">
            <i class="fa-solid ${alreadyIn ? 'fa-check' : 'fa-plus'}"></i> ${alreadyIn ? 'Adicionado' : 'Adicionar'}
          </button>
        `;

        row.querySelector('.add-item-btn').addEventListener('click', async () => {
          await addVideoToPlaylist(pl.id, video);
        });

        container.appendChild(row);
      });
    }
  }

  if (elements.addToPlaylistModal) {
    elements.addToPlaylistModal.classList.add('active');
  }
}

function closeAddToPlaylistModal() {
  if (elements.addToPlaylistModal) {
    elements.addToPlaylistModal.classList.remove('active');
  }
  state.videoToAddToPlaylist = null;
  if (elements.quickPlaylistTitleInput) {
    elements.quickPlaylistTitleInput.value = '';
  }
}

async function addVideoToPlaylist(playlistId, video) {
  try {
    const payload = {
      videoId: video.id,
      title: video.title,
      type: video.type || 'local',
      thumbnail: video.thumbnail || null,
      author: video.author || null,
      formattedSize: video.formattedSize || null
    };

    const res = await fetch(`/api/playlists/${encodeURIComponent(playlistId)}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${state.token}`
      },
      body: JSON.stringify(payload)
    });

    if (res.ok) {
      showToast(`"${video.title}" adicionado à playlist!`, 'success');
      closeAddToPlaylistModal();
      fetchPlaylists();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || 'Erro ao adicionar vídeo à playlist', 'error');
    }
  } catch (err) {
    showToast('Erro ao comunicar com o servidor', 'error');
  }
}

function openPickVideosModal() {
  if (!elements.pickVideosModal) return;
  elements.pickVideosModal.classList.add('active');
  if (elements.pickVideosSearchInput) {
    elements.pickVideosSearchInput.value = '';
  }
  renderPickVideosList();
}

function closePickVideosModal() {
  if (elements.pickVideosModal) {
    elements.pickVideosModal.classList.remove('active');
  }
}

function renderPickVideosList(filterText = '') {
  if (!elements.pickVideosList) return;
  elements.pickVideosList.innerHTML = '';

  const currentPl = state.playlists.find(p => p.id === state.currentDetailPlaylistId);
  if (!currentPl) return;

  const currentVideoIds = new Set((currentPl.items || []).map(i => i.videoId));

  const filtered = (state.videos || []).filter(v => {
    if (!filterText) return true;
    return v.title.toLowerCase().includes(filterText.toLowerCase());
  });

  if (filtered.length === 0) {
    elements.pickVideosList.innerHTML = `
      <div style="padding: 1.5rem; text-align: center; color: var(--text-dim); font-size: 0.85rem;">
        Nenhum vídeo encontrado.
      </div>`;
    return;
  }

  filtered.forEach(v => {
    const alreadyIn = currentVideoIds.has(v.id);
    const isYoutube = v.type === 'youtube' || v.id.startsWith('youtube_');
    const isGdrive = v.type === 'gdrive' || v.id.startsWith('gdrive_');
    const isTorrent = v.type === 'torrent' || v.id.startsWith('torrent_');

    let iconHtml = '<i class="fa-solid fa-film" style="color: var(--accent-light);"></i>';
    if (isYoutube) iconHtml = '<i class="fa-brands fa-youtube" style="color: #ef4444;"></i>';
    else if (isGdrive) iconHtml = '<i class="fa-brands fa-google-drive" style="color: #60a5fa;"></i>';
    else if (isTorrent) iconHtml = '<i class="fa-solid fa-magnet" style="color: #c084fc;"></i>';

    const row = document.createElement('div');
    row.className = 'pick-video-row';

    row.innerHTML = `
      <div class="pick-video-info">
        ${iconHtml}
        <span class="pick-video-title" title="${escapeHtml(v.title)}">${escapeHtml(v.title)}</span>
      </div>
      <button type="button" class="btn btn-sm ${alreadyIn ? 'btn-outline' : 'btn-primary'} pick-action-btn">
        <i class="fa-solid ${alreadyIn ? 'fa-check' : 'fa-plus'}"></i> ${alreadyIn ? 'Adicionado' : 'Adicionar'}
      </button>
    `;

    const btn = row.querySelector('.pick-action-btn');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
      await addVideoToPlaylist(currentPl.id, v);
      btn.disabled = false;
      btn.className = 'btn btn-sm btn-outline pick-action-btn';
      btn.innerHTML = '<i class="fa-solid fa-check"></i> Adicionado';
    });

    elements.pickVideosList.appendChild(row);
  });
}

function setupPlaylistUI() {
  // Modal: Open Create Playlist
  if (elements.btnOpenCreatePlaylistModal) {
    elements.btnOpenCreatePlaylistModal.addEventListener('click', () => {
      if (elements.newPlaylistTitleInput) elements.newPlaylistTitleInput.value = '';
      if (elements.newPlaylistDescInput) elements.newPlaylistDescInput.value = '';
      if (elements.createPlaylistModal) elements.createPlaylistModal.classList.add('active');
      setTimeout(() => elements.newPlaylistTitleInput?.focus(), 100);
    });
  }

  // Modal: Close Create Playlist
  const closeCreateModal = () => {
    if (elements.createPlaylistModal) elements.createPlaylistModal.classList.remove('active');
  };
  if (elements.btnCloseCreatePlaylistModal) elements.btnCloseCreatePlaylistModal.addEventListener('click', closeCreateModal);
  if (elements.btnCancelCreatePlaylist) elements.btnCancelCreatePlaylist.addEventListener('click', closeCreateModal);

  // Form: Create Playlist Submit
  if (elements.createPlaylistForm) {
    elements.createPlaylistForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = elements.newPlaylistTitleInput.value.trim();
      const description = elements.newPlaylistDescInput ? elements.newPlaylistDescInput.value.trim() : '';

      if (!title) return;

      try {
        const res = await fetch('/api/playlists', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${state.token}`
          },
          body: JSON.stringify({ title, description })
        });

        if (res.ok) {
          const created = await res.json();
          showToast(`Playlist "${created.title}" criada com sucesso!`, 'success');
          closeCreateModal();
          await fetchPlaylists();
          openPlaylistDetail(created.id);
        } else {
          const err = await res.json().catch(() => ({}));
          showToast(err.error || 'Erro ao criar playlist', 'error');
        }
      } catch (err) {
        showToast('Erro ao comunicar com o servidor', 'error');
      }
    });
  }

  // Refresh playlists button
  if (elements.btnRefreshPlaylists) {
    elements.btnRefreshPlaylists.addEventListener('click', () => {
      fetchPlaylists();
      showToast('Playlists atualizadas', 'info');
    });
  }

  // Back from playlist detail view
  if (elements.btnBackToPlaylists) {
    elements.btnBackToPlaylists.addEventListener('click', closePlaylistDetail);
  }

  // Play full playlist button inside detail view
  if (elements.btnPlayFullPlaylist) {
    elements.btnPlayFullPlaylist.addEventListener('click', () => {
      if (state.currentDetailPlaylistId) {
        startPlaylistInRoom(state.currentDetailPlaylistId, 0);
      }
    });
  }

  // Add video button inside detail view
  if (elements.btnAddVideoToDetailPlaylist) {
    elements.btnAddVideoToDetailPlaylist.addEventListener('click', openPickVideosModal);
  }

  // Delete current playlist from detail view
  if (elements.btnDeleteCurrentPlaylist) {
    elements.btnDeleteCurrentPlaylist.addEventListener('click', () => {
      if (state.currentDetailPlaylistId) {
        const pl = state.playlists.find(p => p.id === state.currentDetailPlaylistId);
        if (pl) deletePlaylistPrompt(pl);
      }
    });
  }

  // Playlist Banner Controls
  if (elements.btnPlaylistPrev) {
    elements.btnPlaylistPrev.addEventListener('click', () => {
      state.socket?.emit('playlist_prev');
    });
  }

  if (elements.btnPlaylistNext) {
    elements.btnPlaylistNext.addEventListener('click', () => {
      state.socket?.emit('playlist_next');
    });
  }

  if (elements.btnPlaylistStop) {
    elements.btnPlaylistStop.addEventListener('click', () => {
      state.socket?.emit('stop_playlist');
    });
  }

  // Add to Playlist Modal Close
  if (elements.btnCloseAddToPlaylistModal) {
    elements.btnCloseAddToPlaylistModal.addEventListener('click', closeAddToPlaylistModal);
  }

  // Quick Create and Add
  if (elements.btnQuickCreateAndAdd) {
    elements.btnQuickCreateAndAdd.addEventListener('click', async () => {
      const title = elements.quickPlaylistTitleInput?.value.trim();
      if (!title) {
        showToast('Digite um nome para a playlist', 'info');
        return;
      }

      if (!state.videoToAddToPlaylist) return;

      try {
        const res = await fetch('/api/playlists', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${state.token}`
          },
          body: JSON.stringify({ title, description: '' })
        });

        if (res.ok) {
          const created = await res.json();
          await addVideoToPlaylist(created.id, state.videoToAddToPlaylist);
        } else {
          showToast('Erro ao criar playlist', 'error');
        }
      } catch (err) {
        showToast('Erro ao comunicar com o servidor', 'error');
      }
    });
  }

  // Pick Videos Modal Close
  if (elements.btnClosePickVideosModal) {
    elements.btnClosePickVideosModal.addEventListener('click', closePickVideosModal);
  }

  // Pick Videos Search Input
  if (elements.pickVideosSearchInput) {
    elements.pickVideosSearchInput.addEventListener('input', (e) => {
      renderPickVideosList(e.target.value.trim());
    });
  }
}

/* ==========================================================================
   Upload Modal & Google Drive Integration
   ========================================================================== */

let selectedFile = null;

function setupUploadModal() {
  const {
    uploadModal,
    btnOpenUploadModal,
    btnCloseUploadModal,
    btnCancelUpload,
    btnQuickUpload,
    dropZone,
    videoFileInput,
    selectedFileInfo,
    selectedFileName,
    selectedFileSize,
    btnRemoveSelectedFile,
    btnSubmitUpload,
    uploadProgressContainer,
    uploadProgressBar,
    uploadProgressPercent,
    uploadStatusText,
    uploadForm,
    // Google Drive
    btnQuickGdrive,
    btnOpenGdriveModal,
    tabBtnLocalUpload,
    tabBtnGdrive,
    gdriveForm,
    gdriveUrlInput,
    btnVerifyGdrive,
    gdrivePreviewCard,
    gdrivePreviewTitle,
    gdrivePreviewSize,
    gdriveCustomTitleInput,
    gdriveProgressContainer,
    gdriveProgressBar,
    gdriveProgressPercent,
    gdriveStatusText,
    btnCancelGdrive,
    btnSubmitGdrive,
    // Torrent & Magnet
    btnQuickTorrent,
    btnOpenTorrentModal,
    tabBtnTorrent,
    torrentForm,
    magnetInput,
    btnVerifyTorrent,
    torrentDropZone,
    torrentFileInput,
    selectedTorrentFileInfo,
    selectedTorrentFileName,
    selectedTorrentFileSize,
    btnRemoveSelectedTorrentFile,
    torrentPreviewCard,
    torrentPreviewTitle,
    torrentPreviewSize,
    torrentPreviewPeers,
    torrentCustomTitleInput,
    torrentProgressContainer,
    torrentProgressBar,
    torrentProgressPercent,
    torrentStatusText,
    btnCancelTorrent,
    btnSubmitTorrent,
    // YouTube
    btnQuickYoutube,
    btnOpenYoutubeModal,
    tabBtnYoutube,
    youtubeForm,
    youtubeUrlInput,
    btnVerifyYoutube,
    btnTestYoutubeExample,
    youtubePreviewCard,
    youtubePreviewThumb,
    youtubePreviewTitle,
    youtubePreviewAuthor,
    youtubeCustomTitleInput,
    youtubeProgressContainer,
    youtubeProgressBar,
    youtubeStatusText,
    btnCancelYoutube,
    btnSubmitYoutube
  } = elements;

  const switchModalTab = (tab) => {
    tabBtnLocalUpload.classList.toggle('active', tab === 'local');
    tabBtnGdrive.classList.toggle('active', tab === 'gdrive');
    if (tabBtnTorrent) tabBtnTorrent.classList.toggle('active', tab === 'torrent');
    if (tabBtnYoutube) tabBtnYoutube.classList.toggle('active', tab === 'youtube');

    uploadForm.classList.toggle('hidden', tab !== 'local');
    uploadForm.classList.toggle('active', tab === 'local');

    gdriveForm.classList.toggle('hidden', tab !== 'gdrive');
    gdriveForm.classList.toggle('active', tab === 'gdrive');

    if (torrentForm) {
      torrentForm.classList.toggle('hidden', tab !== 'torrent');
      torrentForm.classList.toggle('active', tab === 'torrent');
    }

    if (youtubeForm) {
      youtubeForm.classList.toggle('hidden', tab !== 'youtube');
      youtubeForm.classList.toggle('active', tab === 'youtube');
    }

    if (tab === 'gdrive') setTimeout(() => gdriveUrlInput?.focus(), 100);
    if (tab === 'torrent') setTimeout(() => magnetInput?.focus(), 100);
    if (tab === 'youtube') setTimeout(() => youtubeUrlInput?.focus(), 100);
  };

  const openModal = (tab = 'local') => {
    uploadModal.classList.add('active');
    switchModalTab(tab);
    resetUploadForm();
    resetGdriveForm();
    resetTorrentForm();
    resetYoutubeForm();
  };

  const closeModal = () => {
    uploadModal.classList.remove('active');
    resetUploadForm();
    resetGdriveForm();
    resetTorrentForm();
    resetYoutubeForm();
  };

  btnOpenUploadModal.addEventListener('click', () => openModal('local'));
  if (btnQuickUpload) btnQuickUpload.addEventListener('click', () => openModal('local'));
  if (btnOpenGdriveModal) btnOpenGdriveModal.addEventListener('click', () => openModal('gdrive'));
  if (btnQuickGdrive) btnQuickGdrive.addEventListener('click', () => openModal('gdrive'));
  if (btnOpenTorrentModal) btnOpenTorrentModal.addEventListener('click', () => openModal('torrent'));
  if (btnQuickTorrent) btnQuickTorrent.addEventListener('click', () => openModal('torrent'));
  if (btnOpenYoutubeModal) btnOpenYoutubeModal.addEventListener('click', () => openModal('youtube'));
  if (btnQuickYoutube) btnQuickYoutube.addEventListener('click', () => openModal('youtube'));

  btnCloseUploadModal.addEventListener('click', closeModal);
  btnCancelUpload.addEventListener('click', closeModal);
  if (btnCancelGdrive) btnCancelGdrive.addEventListener('click', closeModal);
  if (btnCancelTorrent) btnCancelTorrent.addEventListener('click', closeModal);
  if (btnCancelYoutube) btnCancelYoutube.addEventListener('click', closeModal);

  tabBtnLocalUpload.addEventListener('click', () => switchModalTab('local'));
  tabBtnGdrive.addEventListener('click', () => switchModalTab('gdrive'));
  if (tabBtnTorrent) tabBtnTorrent.addEventListener('click', () => switchModalTab('torrent'));
  if (tabBtnYoutube) tabBtnYoutube.addEventListener('click', () => switchModalTab('youtube'));

  // --- Local File Upload Logic ---
  dropZone.addEventListener('click', () => videoFileInput.click());

  ['dragenter', 'dragover'].forEach(name => {
    dropZone.addEventListener(name, (e) => {
      e.preventDefault();
      dropZone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach(name => {
    dropZone.addEventListener(name, (e) => {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
    });
  });

  dropZone.addEventListener('drop', (e) => {
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFileSelection(files[0]);
    }
  });

  videoFileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      handleFileSelection(e.target.files[0]);
    }
  });

  btnRemoveSelectedFile.addEventListener('click', resetUploadForm);

  function handleFileSelection(file) {
    selectedFile = file;
    selectedFileName.textContent = file.name;
    const sizeInMB = (file.size / (1024 * 1024)).toFixed(1);
    selectedFileSize.textContent = `${sizeInMB} MB`;

    dropZone.classList.add('hidden');
    selectedFileInfo.classList.remove('hidden');
    btnSubmitUpload.disabled = false;

    if (!elements.videoTitleInput.value) {
      const titleWithoutExt = file.name.replace(/\.[^/.]+$/, "");
      elements.videoTitleInput.value = titleWithoutExt;
    }
  }

  function resetUploadForm() {
    selectedFile = null;
    videoFileInput.value = '';
    elements.videoTitleInput.value = '';
    dropZone.classList.remove('hidden');
    selectedFileInfo.classList.add('hidden');
    uploadProgressContainer.classList.add('hidden');
    uploadProgressBar.style.width = '0%';
    uploadProgressPercent.textContent = '0%';
    btnSubmitUpload.disabled = true;
  }

  uploadForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!selectedFile) return;

    const formData = new FormData();
    formData.append('video', selectedFile);
    formData.append('title', elements.videoTitleInput.value.trim());

    uploadProgressContainer.classList.remove('hidden');
    btnSubmitUpload.disabled = true;
    uploadStatusText.textContent = 'Enviando arquivo...';

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/videos/upload', true);
    xhr.setRequestHeader('Authorization', `Bearer ${state.token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        uploadProgressBar.style.width = `${percent}%`;
        uploadProgressPercent.textContent = `${percent}%`;
        if (percent === 100) {
          uploadStatusText.textContent = 'Processando vídeo no servidor...';
        }
      }
    };

    xhr.onload = () => {
      if (xhr.status === 201) {
        const response = JSON.parse(xhr.responseText);
        showToast('Upload concluído com sucesso!', 'success');
        closeModal();
        fetchVideoLibrary();

        if (!state.currentVideo && response.video) {
          state.socket.emit('change_video', {
            videoId: response.video.filename,
            videoTitle: response.video.title
          });
        }
      } else {
        showToast('Erro ao enviar vídeo', 'error');
        uploadStatusText.textContent = 'Falha no envio';
        btnSubmitUpload.disabled = false;
      }
    };

    xhr.onerror = () => {
      showToast('Erro de rede durante o upload', 'error');
      uploadStatusText.textContent = 'Erro de rede';
      btnSubmitUpload.disabled = false;
    };

    xhr.send(formData);
  });

  // --- Google Drive Link Logic ---
  let verifiedGdriveData = null;

  function resetGdriveForm() {
    verifiedGdriveData = null;
    if (gdriveUrlInput) gdriveUrlInput.value = '';
    if (gdriveCustomTitleInput) gdriveCustomTitleInput.value = '';
    if (gdrivePreviewCard) gdrivePreviewCard.classList.add('hidden');
    if (gdriveProgressContainer) gdriveProgressContainer.classList.add('hidden');
    if (gdriveProgressBar) gdriveProgressBar.style.width = '0%';
    if (btnSubmitGdrive) btnSubmitGdrive.disabled = false;
    const defaultRadio = document.querySelector('input[name="gdriveMode"][value="stream"]');
    if (defaultRadio) defaultRadio.checked = true;
  }

  async function verifyGoogleDriveUrl() {
    const rawUrl = gdriveUrlInput.value.trim();
    if (!rawUrl) {
      showToast('Por favor, cole um link do Google Drive', 'warning');
      return;
    }

    const originalBtnText = btnVerifyGdrive.innerHTML;
    btnVerifyGdrive.disabled = true;
    btnVerifyGdrive.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verificando...';

    try {
      const res = await fetch('/api/videos/gdrive/preview', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${state.token}`
        },
        body: JSON.stringify({ url: rawUrl })
      });

      const data = await res.json();

      if (res.ok && data.success) {
        verifiedGdriveData = data;
        gdrivePreviewCard.classList.remove('hidden');
        gdrivePreviewTitle.textContent = data.title;
        gdrivePreviewSize.innerHTML = `<i class="fa-solid fa-hard-drive"></i> ${data.formattedSize}`;
        if (!gdriveCustomTitleInput.value) {
          gdriveCustomTitleInput.value = data.title;
        }
        showToast('Link do Google Drive verificado com sucesso!', 'success');
      } else {
        verifiedGdriveData = null;
        gdrivePreviewCard.classList.add('hidden');
        showToast(data.error || 'Não foi possível verificar o arquivo do Google Drive.', 'error', 4500);
      }
    } catch (err) {
      showToast('Erro ao comunicar com o servidor para verificar o link', 'error');
    } finally {
      btnVerifyGdrive.disabled = false;
      btnVerifyGdrive.innerHTML = originalBtnText;
    }
  }

  btnVerifyGdrive.addEventListener('click', verifyGoogleDriveUrl);

  // Auto-verify on paste
  gdriveUrlInput.addEventListener('paste', () => {
    setTimeout(verifyGoogleDriveUrl, 200);
  });

  gdriveForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = gdriveUrlInput.value.trim();
    if (!url) {
      showToast('Cole o link do Google Drive antes de adicionar', 'warning');
      return;
    }

    const title = gdriveCustomTitleInput.value.trim();
    const modeInput = document.querySelector('input[name="gdriveMode"]:checked');
    const downloadToServer = modeInput ? modeInput.value === 'download' : false;

    btnSubmitGdrive.disabled = true;
    gdriveProgressContainer.classList.remove('hidden');
    gdriveProgressBar.style.width = '40%';
    gdriveProgressPercent.textContent = 'Processando...';
    gdriveStatusText.textContent = downloadToServer ? 'Preparando download no servidor...' : 'Adicionando vídeo à sala...';

    try {
      const res = await fetch('/api/videos/gdrive', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${state.token}`
        },
        body: JSON.stringify({
          url,
          title,
          downloadToServer
        })
      });

      const data = await res.json();

      if (res.ok) {
        gdriveProgressBar.style.width = '100%';
        gdriveProgressPercent.textContent = '100%';
        showToast(data.message || 'Vídeo do Google Drive adicionado com sucesso!', 'success');
        closeModal();
        fetchVideoLibrary();

        // If nothing is playing, play this video immediately in the room
        if (!state.currentVideo && data.video) {
          state.socket.emit('change_video', {
            videoId: data.video.id,
            videoTitle: data.video.title
          });
        }
      } else {
        showToast(data.error || 'Erro ao adicionar vídeo do Google Drive', 'error', 4500);
        gdriveProgressContainer.classList.add('hidden');
        btnSubmitGdrive.disabled = false;
      }
    } catch (err) {
      showToast('Erro de rede ao adicionar vídeo do Google Drive', 'error');
      gdriveProgressContainer.classList.add('hidden');
      btnSubmitGdrive.disabled = false;
    }
  });

  // --- Torrent & Magnet Integration (100% Ephemeral RAM) ---
  let selectedTorrentFile = null;
  let verifiedTorrentData = null;

  function resetTorrentForm() {
    selectedTorrentFile = null;
    verifiedTorrentData = null;
    if (magnetInput) magnetInput.value = '';
    if (torrentCustomTitleInput) torrentCustomTitleInput.value = '';
    if (torrentFileInput) torrentFileInput.value = '';
    if (torrentDropZone) torrentDropZone.classList.remove('hidden');
    if (selectedTorrentFileInfo) selectedTorrentFileInfo.classList.add('hidden');
    if (torrentPreviewCard) torrentPreviewCard.classList.add('hidden');
    if (torrentProgressContainer) torrentProgressContainer.classList.add('hidden');
    if (torrentProgressBar) torrentProgressBar.style.width = '0%';
    if (btnSubmitTorrent) btnSubmitTorrent.disabled = false;
  }

  if (torrentDropZone) {
    torrentDropZone.addEventListener('click', () => torrentFileInput?.click());

    ['dragenter', 'dragover'].forEach(name => {
      torrentDropZone.addEventListener(name, (e) => {
        e.preventDefault();
        torrentDropZone.classList.add('drag-over');
      });
    });

    ['dragleave', 'drop'].forEach(name => {
      torrentDropZone.addEventListener(name, (e) => {
        e.preventDefault();
        torrentDropZone.classList.remove('drag-over');
      });
    });

    torrentDropZone.addEventListener('drop', (e) => {
      const files = e.dataTransfer.files;
      if (files.length > 0) {
        handleTorrentFileSelection(files[0]);
      }
    });
  }

  if (torrentFileInput) {
    torrentFileInput.addEventListener('change', (e) => {
      if (e.target.files.length > 0) {
        handleTorrentFileSelection(e.target.files[0]);
      }
    });
  }

  if (btnRemoveSelectedTorrentFile) {
    btnRemoveSelectedTorrentFile.addEventListener('click', resetTorrentForm);
  }

  function handleTorrentFileSelection(file) {
    if (!file.name.endsWith('.torrent')) {
      showToast('Por favor, selecione um arquivo válido com extensão .torrent', 'warning');
      return;
    }
    selectedTorrentFile = file;
    selectedTorrentFileName.textContent = file.name;
    const sizeInKB = (file.size / 1024).toFixed(0);
    selectedTorrentFileSize.textContent = `${sizeInKB} KB`;

    torrentDropZone.classList.add('hidden');
    selectedTorrentFileInfo.classList.remove('hidden');
    if (magnetInput) magnetInput.value = '';

    // Auto-verify torrent file
    verifyTorrentInput();
  }

  async function verifyTorrentInput() {
    const rawMagnet = magnetInput ? magnetInput.value.trim() : '';

    if (!rawMagnet && !selectedTorrentFile) {
      showToast('Insira um link Magnet ou selecione um arquivo .torrent', 'warning');
      return;
    }

    const originalBtnText = btnVerifyTorrent.innerHTML;
    btnVerifyTorrent.disabled = true;
    btnVerifyTorrent.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Conectando...';

    try {
      let res;
      if (selectedTorrentFile) {
        const formData = new FormData();
        formData.append('torrentFile', selectedTorrentFile);
        if (torrentCustomTitleInput?.value) {
          formData.append('title', torrentCustomTitleInput.value.trim());
        }
        res = await fetch('/api/videos/torrent/preview', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${state.token}` },
          body: formData
        });
      } else {
        res = await fetch('/api/videos/torrent/preview', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${state.token}`
          },
          body: JSON.stringify({ magnet: rawMagnet })
        });
      }

      const data = await res.json();

      if (res.ok && data.success) {
        verifiedTorrentData = data;
        torrentPreviewCard.classList.remove('hidden');
        torrentPreviewTitle.textContent = data.title || data.name;
        torrentPreviewSize.innerHTML = `<i class="fa-solid fa-film"></i> ${data.formattedSize} (RAM)`;
        torrentPreviewPeers.innerHTML = `<i class="fa-solid fa-users"></i> ${data.numPeers} seeds/peers`;

        if (torrentCustomTitleInput && !torrentCustomTitleInput.value) {
          torrentCustomTitleInput.value = data.title || data.name;
        }
        showToast('Metadados do torrent obtidos com sucesso!', 'success');
      } else {
        verifiedTorrentData = null;
        torrentPreviewCard.classList.add('hidden');
        showToast(data.error || 'Não foi possível conectar ao torrent. Verifique se o link tem seeds ativos.', 'error', 4500);
      }
    } catch (err) {
      showToast('Erro ao comunicar com o servidor para verificar torrent', 'error');
    } finally {
      btnVerifyTorrent.disabled = false;
      btnVerifyTorrent.innerHTML = originalBtnText;
    }
  }

  const btnTestTorrentExample = document.getElementById('btnTestTorrentExample');
  if (btnTestTorrentExample) {
    btnTestTorrentExample.addEventListener('click', () => {
      if (magnetInput) {
        magnetInput.value = 'magnet:?xt=urn:btih:dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c&dn=Big+Buck+Bunny';
        if (torrentCustomTitleInput) torrentCustomTitleInput.value = 'Big Buck Bunny (Exemplo)';
        verifyTorrentInput();
      }
    });
  }

  if (btnVerifyTorrent) {
    btnVerifyTorrent.addEventListener('click', verifyTorrentInput);
  }

  if (magnetInput) {
    magnetInput.addEventListener('paste', () => {
      setTimeout(verifyTorrentInput, 200);
    });
  }

  if (torrentForm) {
    torrentForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawMagnet = magnetInput ? magnetInput.value.trim() : '';

      if (!rawMagnet && !selectedTorrentFile) {
        showToast('Cole um link Magnet ou envie um arquivo .torrent', 'warning');
        return;
      }

      const userTitle = torrentCustomTitleInput ? torrentCustomTitleInput.value.trim() : '';

      btnSubmitTorrent.disabled = true;
      torrentProgressContainer.classList.remove('hidden');
      torrentProgressBar.style.width = '45%';
      torrentProgressPercent.textContent = 'Iniciando...';
      torrentStatusText.textContent = 'Carregando torrent na memória RAM...';

      try {
        let res;
        if (selectedTorrentFile) {
          const formData = new FormData();
          formData.append('torrentFile', selectedTorrentFile);
          if (userTitle) formData.append('title', userTitle);
          res = await fetch('/api/videos/torrent', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${state.token}` },
            body: formData
          });
        } else {
          res = await fetch('/api/videos/torrent', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${state.token}`
            },
            body: JSON.stringify({
              magnet: rawMagnet,
              title: userTitle
            })
          });
        }

        const data = await res.json();

        if (res.ok) {
          torrentProgressBar.style.width = '100%';
          torrentProgressPercent.textContent = '100%';
          showToast('Torrent pronto para streaming em RAM!', 'success');
          closeModal();
          fetchVideoLibrary();

          // If nothing is playing, play this torrent video immediately in the room
          if (!state.currentVideo && data.video) {
            state.socket.emit('change_video', {
              videoId: data.video.id,
              videoTitle: data.video.title
            });
          }
        } else {
          showToast(data.error || 'Erro ao carregar torrent', 'error', 4500);
          torrentProgressContainer.classList.add('hidden');
          btnSubmitTorrent.disabled = false;
        }
      } catch (err) {
        showToast('Erro de rede ao carregar torrent', 'error');
        torrentProgressContainer.classList.add('hidden');
        btnSubmitTorrent.disabled = false;
      }
    });
  }

  // --- YouTube Integration Logic ---
  let verifiedYoutubeData = null;

  function resetYoutubeForm() {
    verifiedYoutubeData = null;
    if (youtubeUrlInput) youtubeUrlInput.value = '';
    if (youtubeCustomTitleInput) youtubeCustomTitleInput.value = '';
    if (youtubePreviewCard) youtubePreviewCard.classList.add('hidden');
    if (youtubeProgressContainer) youtubeProgressContainer.classList.add('hidden');
    if (btnSubmitYoutube) btnSubmitYoutube.disabled = false;
  }

  async function verifyYoutubeInput() {
    const rawUrl = youtubeUrlInput ? youtubeUrlInput.value.trim() : '';
    if (!rawUrl) {
      showToast('Por favor, cole um link ou ID do vídeo do YouTube', 'warning');
      return;
    }

    const originalBtnText = btnVerifyYoutube ? btnVerifyYoutube.innerHTML : '';
    if (btnVerifyYoutube) {
      btnVerifyYoutube.disabled = true;
      btnVerifyYoutube.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verificando...';
    }

    try {
      const res = await fetch('/api/videos/youtube/preview', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${state.token}`
        },
        body: JSON.stringify({ url: rawUrl })
      });

      const data = await res.json();

      if (res.ok && data.success) {
        verifiedYoutubeData = data;
        if (youtubePreviewCard) youtubePreviewCard.classList.remove('hidden');
        if (youtubePreviewTitle) youtubePreviewTitle.textContent = data.title;
        if (youtubePreviewAuthor) youtubePreviewAuthor.innerHTML = `<i class="fa-solid fa-circle-user"></i> ${escapeHtml(data.author || 'YouTube')}`;
        if (youtubePreviewThumb) youtubePreviewThumb.src = data.thumbnail || '';
        if (youtubeCustomTitleInput && !youtubeCustomTitleInput.value) {
          youtubeCustomTitleInput.value = data.title;
        }
        showToast('Vídeo do YouTube localizado com sucesso!', 'success');
      } else {
        verifiedYoutubeData = null;
        if (youtubePreviewCard) youtubePreviewCard.classList.add('hidden');
        showToast(data.error || 'Não foi possível encontrar o vídeo do YouTube.', 'error', 4500);
      }
    } catch (err) {
      showToast('Erro ao comunicar com o servidor para consultar o YouTube', 'error');
    } finally {
      if (btnVerifyYoutube) {
        btnVerifyYoutube.disabled = false;
        btnVerifyYoutube.innerHTML = originalBtnText;
      }
    }
  }

  if (btnTestYoutubeExample) {
    btnTestYoutubeExample.addEventListener('click', () => {
      if (youtubeUrlInput) {
        youtubeUrlInput.value = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
        if (youtubeCustomTitleInput) youtubeCustomTitleInput.value = 'Rick Astley - Never Gonna Give You Up';
        verifyYoutubeInput();
      }
    });
  }

  if (btnVerifyYoutube) {
    btnVerifyYoutube.addEventListener('click', verifyYoutubeInput);
  }

  if (youtubeUrlInput) {
    youtubeUrlInput.addEventListener('paste', () => {
      setTimeout(verifyYoutubeInput, 200);
    });
  }

  if (youtubeForm) {
    youtubeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawUrl = youtubeUrlInput ? youtubeUrlInput.value.trim() : '';

      if (!rawUrl) {
        showToast('Cole o link do YouTube antes de transmitir', 'warning');
        return;
      }

      const userTitle = youtubeCustomTitleInput ? youtubeCustomTitleInput.value.trim() : '';

      btnSubmitYoutube.disabled = true;
      if (youtubeProgressContainer) youtubeProgressContainer.classList.remove('hidden');
      if (youtubeStatusText) youtubeStatusText.textContent = 'Adicionando vídeo à sala...';

      try {
        const res = await fetch('/api/videos/youtube', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${state.token}`
          },
          body: JSON.stringify({
            url: rawUrl,
            title: userTitle
          })
        });

        const data = await res.json();

        if (res.ok) {
          showToast('Vídeo do YouTube adicionado com sucesso!', 'success');
          closeModal();
          fetchVideoLibrary();

          // Immediately play in the room
          if (data.video) {
            state.socket.emit('change_video', {
              videoId: data.video.id,
              videoTitle: data.video.title
            });
          }
        } else {
          showToast(data.error || 'Erro ao adicionar vídeo do YouTube', 'error', 4500);
          if (youtubeProgressContainer) youtubeProgressContainer.classList.add('hidden');
          btnSubmitYoutube.disabled = false;
        }
      } catch (err) {
        showToast('Erro de rede ao adicionar vídeo do YouTube', 'error');
        if (youtubeProgressContainer) youtubeProgressContainer.classList.add('hidden');
        btnSubmitYoutube.disabled = false;
      }
    });
  }
}

/* ==========================================================================
   UI Event Handlers & Tabs
   ========================================================================== */

function setupTabs() {
  elements.tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.tab;
      elements.tabButtons.forEach(b => b.classList.remove('active'));
      elements.tabContents.forEach(c => c.classList.remove('active'));

      btn.classList.add('active');
      const targetContent = document.getElementById(targetId);
      if (targetContent) targetContent.classList.add('active');
    });
  });
}

function setupEventListeners() {
  // Logout
  elements.btnLogout.addEventListener('click', logout);

  // Live Screen Share Toggle
  elements.btnToggleScreenShare.addEventListener('click', toggleScreenShare);
  if (elements.btnQuickScreenShare) {
    elements.btnQuickScreenShare.addEventListener('click', toggleScreenShare);
  }

  // Chat form submit
  elements.chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = elements.chatInput.value.trim();
    if (!text) return;

    state.socket.emit('send_message', { text });
    elements.chatInput.value = '';

    // Keep input focused on mobile so keyboard stays open continuously
    if (elements.chatInput) {
      elements.chatInput.focus();
    }
    setTimeout(scrollChatToBottom, 60);
  });

  // Prevent send button from stealing focus from chatInput on mobile touch
  if (elements.btnSendMessage) {
    const handleSendPointer = (e) => {
      e.preventDefault(); // Prevents input from blurring!
      const text = elements.chatInput.value.trim();
      if (text) {
        state.socket.emit('send_message', { text });
        elements.chatInput.value = '';
        setTimeout(scrollChatToBottom, 60);
      }
      if (elements.chatInput) {
        elements.chatInput.focus();
      }
    };

    elements.btnSendMessage.addEventListener('pointerdown', (e) => e.preventDefault());
    elements.btnSendMessage.addEventListener('touchstart', handleSendPointer, { passive: false });
  }

  // Change room button (and allow tapping room name directly)
  const triggerChangeRoom = async () => {
    const target = await customPrompt({
      title: 'Trocar de Sala',
      message: 'Digite o link de convite ou nome da sala que deseja entrar:',
      hint: 'Dica: se for a sala de um amigo, cole o link completo com o convite.',
      defaultValue: state.roomId || '',
      placeholder: 'ex: sala-amigos ou cole o link do convite...',
      confirmText: 'Entrar na Sala',
      cancelText: 'Cancelar',
      icon: 'fa-solid fa-door-open',
      variant: 'info'
    });
    if (!target || !target.trim()) return;
    const input = target.trim();
    if (input.includes('room=')) {
      try {
        const urlObj = new URL(input.startsWith('http') ? input : `http://localhost/${input}`);
        const r = urlObj.searchParams.get('room');
        const inv = urlObj.searchParams.get('invite');
        if (r) {
          let dest = `${window.location.pathname}?room=${encodeURIComponent(r.trim().toLowerCase())}`;
          if (inv) dest += `&invite=${encodeURIComponent(inv.trim())}`;
          window.location.href = dest;
          return;
        }
      } catch (e) {
        console.warn('Erro ao processar URL informada:', e);
      }
    }
    const sanitized = input.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    if (sanitized && sanitized !== state.roomId) {
      window.location.href = `${window.location.pathname}?room=${encodeURIComponent(sanitized)}`;
    }
  };
  elements.btnChangeRoom.addEventListener('click', triggerChangeRoom);
  if (elements.currentRoomDisplay) {
    elements.currentRoomDisplay.addEventListener('click', triggerChangeRoom);
    elements.currentRoomDisplay.title = 'Toque para trocar de sala';
  }

  // Quick return to personal room
  if (elements.btnMyRoom) {
    elements.btnMyRoom.addEventListener('click', () => {
      const myRoom = state.user?.personalRoomId;
      if (myRoom && myRoom !== state.roomId) {
        window.location.href = `${window.location.pathname}?room=${encodeURIComponent(myRoom)}`;
      }
    });
  }

  // Copy invite link
  elements.btnCopyInvite.addEventListener('click', () => {
    const inviteUrl = new URL(window.location.origin + window.location.pathname);
    inviteUrl.searchParams.set('room', state.roomId);
    if (state.roomInviteToken) {
      inviteUrl.searchParams.set('invite', state.roomInviteToken);
    }
    navigator.clipboard.writeText(inviteUrl.toString()).then(() => {
      const msg = state.isRoomOwner
        ? 'Link de convite seguro copiado! Envie este link aos seus amigos para eles entrarem na sua sala.'
        : 'Link de convite da sala copiado!';
      showToast(msg, 'success', 4000);
    }).catch(() => {
      showToast('Não foi possível copiar o link', 'error');
    });
  });

  // Regenerate invite link (Owner only)
  if (elements.btnRegenerateInvite) {
    elements.btnRegenerateInvite.addEventListener('click', async () => {
      const confirmed = await customConfirm({
        title: 'Gerar Novo Link de Convite',
        message: 'Deseja gerar um novo link de convite para sua sala?',
        hint: 'Atenção: todos os links de convite enviados anteriormente deixarão de funcionar imediatamente.',
        confirmText: 'Gerar Novo Link',
        cancelText: 'Cancelar',
        danger: true,
        variant: 'warning',
        icon: 'fa-solid fa-arrows-rotate'
      });
      if (confirmed) {
        state.socket.emit('regenerate_invite');
      }
    });
  }

  // Resync button
  elements.btnResync.addEventListener('click', handleResync);

  // Refresh videos list
  elements.btnRefreshVideos.addEventListener('click', fetchVideoLibrary);

  // Strict anti-zoom protection on mobile (no pinch, no double-tap zoom)
  document.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length > 1) {
      e.preventDefault();
    }
  }, { passive: false });

  document.addEventListener('touchmove', (e) => {
    if (e.touches && e.touches.length > 1) {
      e.preventDefault();
    }
  }, { passive: false });

  let lastTouchEnd = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouchEnd <= 300) {
      // Prevent double-tap zoom unless tapping form inputs
      if (!['INPUT', 'TEXTAREA', 'BUTTON'].includes(e.target.tagName)) {
        e.preventDefault();
      }
    }
    lastTouchEnd = now;
  }, { passive: false });

  // Helper to keep chat messages scrolled to the newest message
  const scrollChatToBottom = () => {
    if (elements.chatMessages) {
      elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
    }
  };

  // Mobile visualViewport dynamic height tracker
  const updateMobileHeight = () => {
    if (window.innerWidth <= 768 && window.visualViewport) {
      const vh = window.visualViewport.height;
      document.documentElement.style.setProperty('--app-height', `${vh}px`);
      window.scrollTo(0, 0);
    }
  };

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', updateMobileHeight);
    window.visualViewport.addEventListener('scroll', updateMobileHeight);
    updateMobileHeight();
  }
  window.addEventListener('resize', updateMobileHeight);

  // Mobile keyboard handling (expand chat view and adjust heights)
  if (elements.chatInput) {
    let blurTimeout = null;

    const openKeyboardMode = () => {
      if (blurTimeout) clearTimeout(blurTimeout);
      if (window.innerWidth <= 768) {
        document.body.classList.add('keyboard-open');
        updateMobileHeight();
        setTimeout(scrollChatToBottom, 100);
        setTimeout(scrollChatToBottom, 300);
      }
    };

    const closeKeyboardMode = () => {
      if (document.body.classList.contains('keyboard-open')) {
        document.body.classList.remove('keyboard-open');
        updateMobileHeight();
        setTimeout(scrollChatToBottom, 150);
      }
    };

    elements.chatInput.addEventListener('focus', openKeyboardMode);

    elements.chatInput.addEventListener('blur', () => {
      // Debounce blur so tapping the send button never closes the keyboard
      blurTimeout = setTimeout(() => {
        if (document.activeElement !== elements.chatInput) {
          closeKeyboardMode();
        }
      }, 150);
    });

    // Tap on messages list closes the keyboard
    if (elements.chatMessages) {
      elements.chatMessages.addEventListener('touchstart', () => {
        if (document.activeElement === elements.chatInput) {
          elements.chatInput.blur();
        }
      });
    }

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => {
        if (window.innerWidth <= 768) {
          const isKeyboard = window.visualViewport.height < window.innerHeight * 0.75;
          if (!isKeyboard) {
            closeKeyboardMode();
          } else {
            openKeyboardMode();
          }
        }
      });
    }
  }

  // Browse videos quick button from overlay (if present)
  if (elements.btnBrowseVideos) {
    elements.btnBrowseVideos.addEventListener('click', () => {
      const videosTabBtn = document.querySelector('[data-tab="videosTab"]');
      if (videosTabBtn) {
        videosTabBtn.click();
        videosTabBtn.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  // Handle mobile landscape fullscreen & true fullscreen transitions
  let wasLandscape = false;
  let isRedirectingFs = false;

  const triggerLandscapeChatMessages = () => {
    const overlay = elements.landscapeChatOverlay || document.getElementById('landscapeChatOverlay');
    if (!overlay) return;
    overlay.innerHTML = '';
    let list = (state.recentMessages && state.recentMessages.length > 0) ? state.recentMessages : [];
    if (list.length === 0 && elements.chatMessages) {
      // Fallback: extract last messages from DOM chat bubbles
      const bubbles = elements.chatMessages.querySelectorAll('.chat-bubble');
      bubbles.forEach(b => {
        const sender = b.querySelector('.chat-sender-info span')?.textContent || 'Usuário';
        const text = b.querySelector('.chat-bubble-text')?.textContent || '';
        if (text) list.push({ sender, text });
      });
    }
    if (list.length > 0) {
      const recent = list.slice(-4);
      recent.forEach(m => showLandscapeChatMessage(m));
    }
  };

  const updateFsBtnIcon = (isFs) => {
    const btn = elements.btnPlayerFullscreen || document.getElementById('btnPlayerFullscreen');
    if (!btn) return;
    const icon = btn.querySelector('i');
    if (icon) {
      if (isFs) {
        icon.className = 'fa-solid fa-compress';
        btn.setAttribute('title', 'Sair da Tela Cheia');
      } else {
        icon.className = 'fa-solid fa-expand';
        btn.setAttribute('title', 'Tela Cheia');
      }
    }
  };

  const requestWrapperFullscreen = async () => {
    const wrapper = elements.videoWrapper || document.getElementById('videoWrapper');
    if (!wrapper) return;
    const currentFs = document.fullscreenElement || document.webkitFullscreenElement;
    if (currentFs === wrapper) return;

    try {
      if (wrapper.requestFullscreen) {
        await wrapper.requestFullscreen({ navigationUI: 'hide' });
      } else if (wrapper.webkitRequestFullscreen) {
        await wrapper.webkitRequestFullscreen();
      }
      updateFsBtnIcon(true);
    } catch (err) {
      console.log('Fullscreen request pending user tap:', err);
      const promptBtn = document.getElementById('btnLandscapeFsPrompt');
      if (promptBtn) promptBtn.style.display = 'inline-flex';
    }
  };

  const exitWrapperFullscreen = async () => {
    const currentFs = document.fullscreenElement || document.webkitFullscreenElement;
    if (currentFs) {
      try {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
          await document.webkitExitFullscreen();
        }
        updateFsBtnIcon(false);
      } catch (err) {
        console.log('Exit fullscreen error:', err);
      }
    }
  };

  const handleFullscreenChange = () => {
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    const promptBtn = document.getElementById('btnLandscapeFsPrompt');

    if (fs === elements.player) {
      // If native player controls requested fullscreen alone, transfer to wrapper so chat overlay stays visible!
      if (!isRedirectingFs) {
        isRedirectingFs = true;
        requestWrapperFullscreen().finally(() => {
          isRedirectingFs = false;
        });
      }
      return;
    }

    const isWrapperFs = (fs === (elements.videoWrapper || document.getElementById('videoWrapper')));
    if (isWrapperFs) {
      document.body.classList.add('is-true-fullscreen');
      updateFsBtnIcon(true);
      if (promptBtn) promptBtn.style.display = 'none';
      triggerLandscapeChatMessages();
    } else {
      document.body.classList.remove('is-true-fullscreen');
      updateFsBtnIcon(false);
      const isPhoneLandscape = document.body.classList.contains('is-phone-landscape');
      if (promptBtn && isPhoneLandscape) {
        promptBtn.style.display = 'inline-flex';
      }
    }
  };

  document.addEventListener('fullscreenchange', handleFullscreenChange);
  document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

  const checkLandscapeMode = () => {
    const isLandscape = (window.innerWidth > window.innerHeight) || (window.matchMedia && window.matchMedia('(orientation: landscape)').matches);
    
    // Only small smartphones in landscape (height <= 500px and width < 960px) should use
    // the special mobile fullscreen player with floating chat overlay.
    // Tablets in horizontal (landscape) have screens >= 1024x768 (or >= 960px width & >= 520px height)
    // and must have the exact same desktop layout as a computer!
    const isPhoneLandscape = isLandscape && (window.innerHeight <= 500 || (window.innerWidth < 960 && window.innerHeight < 550));

    const overlay = elements.landscapeChatOverlay || document.getElementById('landscapeChatOverlay');
    const promptBtn = elements.btnLandscapeFsPrompt || document.getElementById('btnLandscapeFsPrompt');
    const isWrapperFs = (document.fullscreenElement === (elements.videoWrapper || document.getElementById('videoWrapper')));

    if (isPhoneLandscape) {
      document.body.classList.add('is-landscape-fullscreen');
      document.body.classList.add('is-phone-landscape');

      if (!wasLandscape) {
        wasLandscape = true;
        triggerLandscapeChatMessages();
        // Request true fullscreen automatically on phone landscape
        requestWrapperFullscreen();
      }

      if (promptBtn) {
        promptBtn.style.display = isWrapperFs ? 'none' : 'inline-flex';
      }
    } else {
      document.body.classList.remove('is-landscape-fullscreen');
      document.body.classList.remove('is-phone-landscape');
      if (promptBtn) promptBtn.style.display = 'none';

      if (wasLandscape) {
        wasLandscape = false;
        if (overlay) overlay.innerHTML = '';
        if (document.fullscreenElement || document.webkitFullscreenElement) {
          exitWrapperFullscreen();
        }
      }
    }
  };

  // Button prompt inside video wrapper
  const promptBtn = elements.btnLandscapeFsPrompt || document.getElementById('btnLandscapeFsPrompt');
  if (promptBtn) {
    promptBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      requestWrapperFullscreen();
    });
    promptBtn.addEventListener('touchend', (e) => {
      e.stopPropagation();
      requestWrapperFullscreen();
    });
  }

  // Custom Fullscreen Toggle Button on Video
  const fsBtn = elements.btnPlayerFullscreen || document.getElementById('btnPlayerFullscreen');
  if (fsBtn) {
    fsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isFs = (document.fullscreenElement === elements.videoWrapper || document.webkitFullscreenElement === elements.videoWrapper);
      if (isFs) {
        exitWrapperFullscreen();
      } else {
        requestWrapperFullscreen();
      }
    });
  }

  // Fullscreen Chat Toggle & Send
  const chatToggleBtn = elements.btnFsChatToggle || document.getElementById('btnFsChatToggle');
  const chatBar = elements.fsChatInputBar || document.getElementById('fsChatInputBar');
  const chatInput = elements.fsChatInput || document.getElementById('fsChatInput');
  const sendBtn = elements.btnFsSend || document.getElementById('btnFsSend');

  if (chatToggleBtn) {
    chatToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (chatBar) {
        chatBar.classList.toggle('hidden');
        if (!chatBar.classList.contains('hidden') && chatInput) {
          chatInput.focus();
        }
      }
    });
  }

  const sendFsMessage = () => {
    if (!chatInput) return;
    const text = chatInput.value.trim();
    if (!text) return;
    if (state.socket) {
      state.socket.emit('send_message', { text });
    }
    chatInput.value = '';
    triggerLandscapeChatMessages();
  };

  if (sendBtn) {
    sendBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      sendFsMessage();
    });
    sendBtn.addEventListener('touchend', (e) => {
      e.preventDefault();
      e.stopPropagation();
      sendFsMessage();
    });
  }

  if (chatInput) {
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendFsMessage();
      }
    });
  }

  // Tap on video wrapper while in true fullscreen or phone landscape brings up recent messages
  if (elements.videoWrapper) {
    elements.videoWrapper.addEventListener('click', (e) => {
      if (e.target.closest('button') || e.target.closest('input')) return;
      const isFs = (document.fullscreenElement || document.webkitFullscreenElement || document.body.classList.contains('is-true-fullscreen'));
      const isPhoneLandscape = document.body.classList.contains('is-phone-landscape');
      if (isFs || isPhoneLandscape) {
        triggerLandscapeChatMessages();
      }
    });
  }

  const handleOrientationAction = () => {
    checkLandscapeMode();
    const isLandscape = (window.innerWidth > window.innerHeight) || (window.matchMedia && window.matchMedia('(orientation: landscape)').matches);
    const isPhoneLandscape = isLandscape && (window.innerHeight <= 500 || (window.innerWidth < 960 && window.innerHeight < 550));

    if (isPhoneLandscape && !document.fullscreenElement && !document.webkitFullscreenElement) {
      // Execute fullscreen only for small smartphones in landscape
      requestWrapperFullscreen();

      // Ensure immediate fullscreen on first tap if browser required transient gesture
      const onFirstTapLandscape = () => {
        if (isPhoneLandscape) {
          requestWrapperFullscreen();
        }
        window.removeEventListener('touchstart', onFirstTapLandscape);
        window.removeEventListener('click', onFirstTapLandscape);
      };
      window.addEventListener('touchstart', onFirstTapLandscape, { passive: true });
      window.addEventListener('click', onFirstTapLandscape);
    }
  };

  window.addEventListener('resize', handleOrientationAction);
  window.addEventListener('orientationchange', () => {
    handleOrientationAction();
    setTimeout(handleOrientationAction, 150);
    setTimeout(handleOrientationAction, 400);
  });
  if (screen.orientation) {
    screen.orientation.addEventListener('change', () => {
      handleOrientationAction();
      setTimeout(handleOrientationAction, 150);
      setTimeout(handleOrientationAction, 400);
    });
  }
  handleOrientationAction();

  // Setup Upload Modal
  setupUploadModal();
}

// Start application check on page load
document.addEventListener('DOMContentLoaded', initAuth);
