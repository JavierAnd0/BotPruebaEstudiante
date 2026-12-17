import { useEffect, useRef } from 'react';
import apiClient from '../../../shared/api/client';
import useAuthStore from '../store/auth.store';

/**
 * Mapea el perfil que devuelve `GET /auth/me` a la forma del store.
 */
function toStoreUser(row) {
  return {
    id:        row.id,
    email:     row.email,
    firstName: row.first_name,
    lastName:  row.last_name,
    role:      row.role,
    schoolId:  row.school_id,
  };
}

/**
 * Destino inicial según el rol tras iniciar sesión.
 */
export function landingPathForRole(role) {
  if (role === 'superadmin') return '/superadmin/schools';
  if (role === 'student')    return '/portal/home';
  return '/app';
}

/**
 * Arranque de sesión: se llama UNA vez (en App). Si hay token persistido,
 * revalida el perfil contra el backend; si no, marca la carga como terminada.
 */
export function useAuthBootstrap() {
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const { token, setUser, clearSession, setLoading } = useAuthStore.getState();
    if (!token) {
      setLoading(false);
      return;
    }

    apiClient.get('/auth/me')
      .then(({ data }) => setUser(toStoreUser(data.data), data.data.modules))
      .catch(() => clearSession());
  }, []);
}

/**
 * Hook de autenticación para componentes.
 */
export function useAuth() {
  const { user, token, loading, modules, setSession, clearSession } = useAuthStore();

  /** Solicita un enlace de acceso para staff. `payload` = { email }. */
  const requestLink = async (payload) => {
    const { data } = await apiClient.post('/auth/request-link', payload);
    return data; // { message, devLink? }
  };

  /** Login de estudiante: usuario + contraseña, con el colegio en `slug`. */
  const studentLogin = async ({ slug, username, password }) => {
    const { data } = await apiClient.post('/auth/student-login', { slug, username, password });
    setSession({ token: data.data.token, user: data.data.user, modules: data.data.modules });
    return data.data.user;
  };

  /** Canjea el token del enlace por una sesión. Devuelve el usuario. */
  const verify = async (linkToken) => {
    const { data } = await apiClient.post('/auth/verify', { token: linkToken });
    setSession({ token: data.data.token, user: data.data.user, modules: data.data.modules });
    return data.data.user;
  };

  const logout = async () => {
    try { await apiClient.post('/auth/logout'); } catch { /* sesión ya inválida */ }
    clearSession();
  };

  return { user, token, loading, modules, requestLink, studentLogin, verify, logout };
}
