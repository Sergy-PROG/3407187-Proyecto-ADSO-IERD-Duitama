import { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stored = localStorage.getItem('ierd_session') || sessionStorage.getItem('ierd_session');
    if (stored) {
      try {
        setUser(JSON.parse(stored));
      } catch {
        setUser(null);
      }
    }
    setLoading(false);
  }, []);

  // ===== LOGIN =====
  // Si el backend bloquea el acceso (estudiante con pagos pendientes, cuenta
  // inactiva...) se devuelve el motivo para mostrárselo al usuario.
  const login = async (email, password, remember = false) => {
    try {
      const result = await api.login(email, password);
      const userData = { ...result.user, logged: true };
      const storage = remember ? localStorage : sessionStorage;
      storage.setItem('ierd_session', JSON.stringify(userData));
      storage.setItem('ierd_token', result.token);
      setUser(userData);
      return { success: true, user: userData };
    } catch (error) {
      return {
        success: false,
        error: error.message || 'Error al conectar con el servidor',
        code: error.code,
        situacion: error.data?.situacion,
        detalle: error.data?.detalle
      };
    }
  };

  // ===== REGISTRO =====
  // Autoregistro de acudiente, profesor o administrador. Los hijos los
  // registra el acudiente desde su panel (botón "+").
  const register = async (payload) => {
    try {
      const result = await api.register(payload);
      return { success: true, user: result.user };
    } catch (error) {
      return { success: false, error: error.message || 'Error al registrar usuario' };
    }
  };

  const logout = () => {
    localStorage.removeItem('ierd_session');
    localStorage.removeItem('ierd_token');
    sessionStorage.removeItem('ierd_session');
    sessionStorage.removeItem('ierd_token');
    setUser(null);
  };

  const updateProfile = async (data) => {
    try {
      if (!user) return { success: false, error: 'No hay usuario autenticado' };
      const result = await api.updateProfile(data);
      const updatedUser = { ...user, ...result.user, logged: true };
      const storage = localStorage.getItem('ierd_session') ? localStorage : sessionStorage;
      storage.setItem('ierd_session', JSON.stringify(updatedUser));
      setUser(updatedUser);
      return { success: true, user: updatedUser };
    } catch (error) {
      return { success: false, error: error.message || 'Error al actualizar el perfil' };
    }
  };

  const getUser = () => user;
  const isAuthenticated = () => user !== null && user.logged === true;
  const hasRole = (role) => Boolean(user) && (user.rol || user.role) === role;

  const value = { user, loading, login, register, logout, updateProfile, getUser, isAuthenticated, hasRole };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe ser usado dentro de un AuthProvider');
  return context;
}
