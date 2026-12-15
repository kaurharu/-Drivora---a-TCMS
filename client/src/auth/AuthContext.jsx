import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [photo, setPhoto] = useState(null);   // your profile picture (or null)
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/auth/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  // Whenever someone is signed in (and past the first-login password page), load their photo
  const userId = user && !user.mustChangePassword ? user.userId : null;
  useEffect(() => {
    if (!userId) return;
    api('/me/photo').then(r => setPhoto(r.photo)).catch(() => setPhoto(null));
  }, [userId]);

  async function login(email, password, role) {
    const me = await api('/auth/login', { method: 'POST', body: { email, password, role } });
    setPhoto(null);
    setUser(me);
    return me;
  }

  async function changePassword(currentPassword, newPassword) {
    const me = await api('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } });
    setUser(me);
    return me;
  }

  async function logout() {
    await api('/auth/logout', { method: 'POST' });
    setUser(null);
    setPhoto(null);
  }

  return (
    <AuthContext.Provider value={{ user, photo, setPhoto, loading, login, changePassword, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
