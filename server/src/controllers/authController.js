import jwt from 'jsonwebtoken';
import { config } from '../config/config.js';
import { getPersonalRoomId } from '../sockets/roomManager.js';

// Verify Google ID token via Google TokenInfo API
const verifyGoogleToken = async (idToken) => {
  const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
  const response = await fetch(url);
  
  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Google token verification failed: ${errorBody}`);
  }

  const payload = await response.json();

  // Validate audience if client ID is configured
  if (config.googleClientId && payload.aud !== config.googleClientId) {
    throw new Error('Google Client ID mismatch');
  }

  return payload;
};

// Google OAuth Login
export const googleLogin = async (req, res) => {
  try {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({ error: 'Credencial do Google ausente.' });
    }

    const googleUser = await verifyGoogleToken(credential);

    const user = {
      id: `google_${googleUser.sub}`,
      name: googleUser.name || googleUser.given_name || 'Usuário Google',
      email: googleUser.email,
      picture: googleUser.picture || '',
      provider: 'google'
    };

    user.personalRoomId = getPersonalRoomId(user);

    // Sign JWT (valid for 7 days)
    const token = jwt.sign(user, config.jwtSecret, { expiresIn: '7d' });

    res.json({
      message: 'Login com Google realizado com sucesso!',
      token,
      user
    });
  } catch (error) {
    console.error('Erro na autenticação do Google:', error.message);
    res.status(401).json({ error: 'Falha na validação da conta Google.' });
  }
};

// Get current authenticated user
export const getMe = (req, res) => {
  const user = {
    ...req.user,
    personalRoomId: req.user.personalRoomId || getPersonalRoomId(req.user)
  };
  res.json({ user });
};

// Public config for frontend
export const getAuthConfig = (req, res) => {
  res.json({
    googleClientId: config.googleClientId || null
  });
};
