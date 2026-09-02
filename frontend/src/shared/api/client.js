import axios from 'axios';
import * as Sentry from '@sentry/react';
import useAuthStore from '../../modules/auth/store/auth.store';

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  timeout: 30000,
});

// ─── Request interceptor: adjunta el token de sesión ─────────────────────────
apiClient.interceptors.request.use((config) => {
  const { token } = useAuthStore.getState();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ─── Response interceptor: manejo global de errores ──────────────────────────
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url    = error.config?.url || '';

    // 401 — Sesión inválida / expirada. No redirige durante el propio login.
    if (status === 401 && !url.includes('/auth/')) {
      useAuthStore.getState().clearSession();
      const isPortal = window.location.pathname.startsWith('/portal');
      window.location.href = isPortal ? '/portal/login' : '/login';
      return Promise.reject(error);
    }

    // 402 — Suscripción vencida o suspendida
    if (status === 402) {
      window.location.href = '/subscription-required';
      return Promise.reject(error);
    }

    // 5xx — Error de servidor: reportar a Sentry con contexto
    if (status >= 500) {
      Sentry.captureException(error, {
        extra: {
          url,
          method: error.config?.method,
          status,
          data:   error.response?.data,
        },
      });
    }

    return Promise.reject(error);
  }
);

export default apiClient;
