import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // On page load or refresh: ask the server "who am I?" (the cookie survives a refresh)
  useEffect(() => {
    api('/auth/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password, role) {
    const me = await api('/auth/login', { method: 'POST', body: { email, password, role } });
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
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, changePassword, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// Any page can write: const { user, logout } = useAuth();
export const useAuth = () => useContext(AuthContext);