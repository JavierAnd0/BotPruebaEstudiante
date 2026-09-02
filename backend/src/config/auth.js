'use strict';

/**
 * Configuración central de autenticación, derivada de variables de entorno.
 * Se lee una sola vez al cargar el módulo.
 */
const appBaseUrl = (process.env.APP_BASE_URL || 'http://localhost:5173').replace(/\/+$/, '');

module.exports = {
  appBaseUrl,

  /** Ruta del frontend que recibe el token del magic link. */
  verifyPath: '/auth/verify',

  /** Validez del enlace de acceso, en minutos. */
  linkTtlMinutes: parseInt(process.env.AUTH_LINK_TTL_MINUTES || '15', 10),

  /** Validez de la sesión, en días. */
  sessionTtlDays: parseInt(process.env.SESSION_TTL_DAYS || '30', 10),

  /** Remitente de los correos de la plataforma. */
  mailFrom: process.env.MAIL_FROM
    || process.env.SMTP_USER
    || 'no-reply@saascolegio.co',

  /**
   * En desarrollo, devuelve el enlace en la respuesta de la API (y lo imprime en consola)
   * para poder iniciar sesión sin un servidor SMTP real. NUNCA en producción.
   */
  devEchoLink: process.env.NODE_ENV !== 'production'
    && process.env.AUTH_DEV_ECHO_LINK !== 'false',

  /** Construye la URL completa del magic link a partir del token crudo. */
  buildVerifyUrl(rawToken) {
    return `${appBaseUrl}${this.verifyPath}?token=${encodeURIComponent(rawToken)}`;
  },
};
