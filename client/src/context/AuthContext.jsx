import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('pos_token') || '');
  const [activeShift, setActiveShift] = useState(null);
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);

  // Authenticated fetch helper that always uses valid token
  const authFetch = async (url, options = {}) => {
    const currentToken = token || localStorage.getItem('pos_token') || '';
    const headers = {
      ...(options.headers || {})
    };

    if (currentToken) {
      headers['Authorization'] = `Bearer ${currentToken}`;
    }

    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, {
      ...options,
      headers
    });

    return res;
  };

  const fetchSettings = async (tokenOverride) => {
    try {
      const activeToken = tokenOverride || token || localStorage.getItem('pos_token');
      const headers = activeToken ? { Authorization: `Bearer ${activeToken}` } : {};
      const res = await fetch('/api/admin/settings', { headers });
      if (res.ok) {
        const data = await res.json();
        setSettings(data);
      }
    } catch (err) {
      console.error('Failed to load settings', err);
    }
  };

  const fetchMe = async (tokenOverride) => {
    const activeToken = tokenOverride || token || localStorage.getItem('pos_token');
    if (!activeToken) {
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${activeToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setActiveShift(data.active_shift);
        setTenant(data.tenant || null);
      } else if (res.status === 401) {
        // Only logout if token is truly rejected by server
        logout();
      }
    } catch (err) {
      console.error('Error verifying user session:', err);
    } finally {
      setLoading(false);
    }
  };

  // On mount or when token changes
  useEffect(() => {
    fetchSettings();
    const stored = localStorage.getItem('pos_token');
    if (stored) {
      fetchMe(stored);
    } else {
      setLoading(false);
    }
  }, []);

  const loginWithPassword = async (username, password) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Login failed');

    localStorage.setItem('pos_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setTenant(data.tenant || null);
    await fetchSettings(data.token);
    await fetchMe(data.token);
    return data.user;
  };

  const loginWithPin = async (pin) => {
    const res = await fetch('/api/auth/pin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'PIN login failed');

    localStorage.setItem('pos_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setTenant(data.tenant || null);
    await fetchSettings(data.token);
    await fetchMe(data.token);
    return data.user;
  };

  const registerTenant = async (formData) => {
    const res = await fetch('/api/tenant/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registration failed');

    localStorage.setItem('pos_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setTenant(data.tenant || null);
    await fetchSettings(data.token);
    await fetchMe(data.token);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('pos_token');
    setToken('');
    setUser(null);
    setTenant(null);
    setActiveShift(null);
  };

  // Permission check helper
  const hasPermission = (permissionCode) => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    return Array.isArray(user.permissions) && user.permissions.includes(permissionCode);
  };

  // Feature toggle helper
  const isFeatureEnabled = (featureKey) => {
    return settings[featureKey] === '1' || settings[featureKey] === 1 || settings[featureKey] === true;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        tenant,
        token: token || localStorage.getItem('pos_token') || '',
        activeShift,
        settings,
        loading,
        authFetch,
        loginWithPassword,
        loginWithPin,
        registerTenant,
        logout,
        hasPermission,
        isFeatureEnabled,
        refreshUser: () => fetchMe(),
        refreshSettings: () => fetchSettings()
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
