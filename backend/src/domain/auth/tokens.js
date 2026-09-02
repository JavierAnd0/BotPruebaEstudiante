'use strict';

const crypto = require('crypto');

/**
 * Utilidades puras para tokens de autenticación (enlaces de acceso y sesiones).
 *
 * El token "crudo" viaja al usuario (por email o en el header Authorization).
 * En la base de datos solo se guarda su hash SHA-256: si la DB se filtra,
 * los tokens no son utilizables.
 */

/** Genera un token aleatorio urlsafe de 256 bits. */
function generateRawToken() {
  return crypto.randomBytes(32).toString('base64url');
}

/** Hash determinista para almacenar/buscar en DB. */
function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

/** Comparación en tiempo constante de dos hashes hex. */
function safeEqualHex(a, b) {
  const bufA = Buffer.from(String(a), 'hex');
  const bufB = Buffer.from(String(b), 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Fecha de expiración a partir de "ahora" + minutos. */
function expiryFromMinutes(minutes, now = new Date()) {
  return new Date(now.getTime() + minutes * 60 * 1000);
}

/** Fecha de expiración a partir de "ahora" + días. */
function expiryFromDays(days, now = new Date()) {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}

module.exports = {
  generateRawToken,
  hashToken,
  safeEqualHex,
  expiryFromMinutes,
  expiryFromDays,
};
