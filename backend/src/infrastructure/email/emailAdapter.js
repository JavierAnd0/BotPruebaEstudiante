'use strict';

const { ResendEmailAdapter } = require('./ResendEmailAdapter');
const { NodemailerEmailAdapter } = require('./NodemailerEmailAdapter');

/**
 * Adaptador de respaldo: no envía nada, solo registra en consola. Evita que un
 * entorno sin configurar rompa flujos (en dev el enlace igual llega por devLink).
 */
class ConsoleEmailAdapter {
  constructor(logger = console) {
    this.logger = logger;
    this.provider = 'console';
  }

  async send({ to, subject }) {
    this.logger.warn(`[email] Sin proveedor configurado — correo NO enviado. to=${to} subject="${subject}"`);
    return { id: null, skipped: true };
  }

  async verify() {
    throw new Error('No hay proveedor de correo configurado (define RESEND_API_KEY o SMTP_*).');
  }
}

const SMTP_PLACEHOLDERS = new Set(['', 'smtp.example.com']);

/** ¿Hay una configuración SMTP real (no el placeholder del .env.example)? */
function hasSmtpConfig() {
  return (
    !!process.env.SMTP_USER &&
    !!process.env.SMTP_PASS &&
    !SMTP_PLACEHOLDERS.has(process.env.SMTP_HOST || '')
  );
}

/** ¿Está configurado algún proveedor de correo real? */
function isEmailConfigured() {
  return !!process.env.RESEND_API_KEY || hasSmtpConfig();
}

/**
 * Devuelve el adaptador de correo según el entorno:
 *   1. RESEND_API_KEY  → Resend (API HTTP)
 *   2. SMTP_* válidos   → Nodemailer (SMTP)
 *   3. nada             → ConsoleEmailAdapter (no envía)
 */
function createEmailAdapter() {
  if (process.env.RESEND_API_KEY) return new ResendEmailAdapter();
  if (hasSmtpConfig()) return new NodemailerEmailAdapter();
  return new ConsoleEmailAdapter();
}

module.exports = { createEmailAdapter, isEmailConfigured, hasSmtpConfig, ConsoleEmailAdapter };
