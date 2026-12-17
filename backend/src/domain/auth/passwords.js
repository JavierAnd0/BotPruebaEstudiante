'use strict';

const crypto = require('crypto');
const bcrypt = require('bcryptjs');

/**
 * Utilidades para credenciales de estudiante (usuario + contraseña).
 *
 * El usuario por defecto es el número de documento del estudiante; la contraseña
 * es aleatoria y solo se muestra una vez a quien la crea (nunca se persiste ni
 * se registra en claro).
 */

// Coste bcrypt: 10 en runtime; más bajo en tests para que no dependan del CPU.
const BCRYPT_ROUNDS = process.env.NODE_ENV === 'test' ? 6 : 10;

/**
 * Llave de cifrado (32 bytes) para `credential_secret`. En producción debe venir
 * de `AUTH_CREDENTIAL_KEY` (base64 o hex de 32 bytes). En desarrollo, si falta,
 * se deriva una llave fija para no bloquear el arranque.
 */
function resolveCredentialKey() {
  const raw = process.env.AUTH_CREDENTIAL_KEY;
  if (raw) {
    const buf = /^[0-9a-fA-F]{64}$/.test(raw)
      ? Buffer.from(raw, 'hex')
      : Buffer.from(raw, 'base64');
    if (buf.length === 32) return buf;
    // Longitud inesperada: normaliza por hash para no romper.
    return crypto.createHash('sha256').update(raw).digest();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_CREDENTIAL_KEY es obligatorio en producción.');
  }
  // eslint-disable-next-line no-console
  console.warn('[auth] AUTH_CREDENTIAL_KEY no definido: usando llave de desarrollo.');
  return crypto.createHash('sha256').update('saascolegio-dev-credential-key').digest();
}

let CREDENTIAL_KEY = null;
const credentialKey = () => (CREDENTIAL_KEY ||= resolveCredentialKey());

// Sin caracteres ambiguos (0/O, 1/l/I) para poder dictarla o imprimirla.
const PASSWORD_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

/** Contraseña legible aleatoria (por defecto 10 caracteres). */
function generateReadablePassword(length = 10) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += PASSWORD_ALPHABET[bytes[i] % PASSWORD_ALPHABET.length];
  }
  return out;
}

/** Hash bcrypt de una contraseña en claro. */
async function hashPassword(plain) {
  return bcrypt.hash(String(plain), BCRYPT_ROUNDS);
}

/** Compara una contraseña en claro contra su hash. Nunca lanza. */
async function verifyPassword(plain, hash) {
  if (!hash) {
    // Ejecuta un compare igualmente para no filtrar por tiempo si el usuario no existe.
    await bcrypt.compare(String(plain), '$2a$10$0000000000000000000000000000000000000000000000000000o');
    return false;
  }
  try {
    return await bcrypt.compare(String(plain), hash);
  } catch {
    return false;
  }
}

/**
 * Genera un `username` único dentro del colegio a partir del documento.
 * Si el documento ya está tomado, prueba `<doc>-<tipo>` y luego `<doc>-2`, `-3`…
 *
 * @param {import('knex').Knex} db
 * @param {string} schoolId
 * @param {string} documentNumber
 * @param {string} [documentType]
 * @returns {Promise<string>}
 */
async function generateStudentUsername(db, schoolId, documentNumber, documentType) {
  const base = String(documentNumber).trim().toLowerCase();

  const taken = async (candidate) => {
    const row = await db('users')
      .where({ school_id: schoolId })
      .whereRaw('lower(username) = ?', [candidate.toLowerCase()])
      .first('id');
    return !!row;
  };

  if (!(await taken(base))) return base;

  const candidates = [];
  if (documentType) candidates.push(`${base}-${String(documentType).trim().toLowerCase()}`);
  for (let n = 2; n <= 99; n++) candidates.push(`${base}-${n}`);

  for (const candidate of candidates) {
    if (!(await taken(candidate))) return candidate;
  }

  // Fallback improbable: sufijo aleatorio.
  return `${base}-${crypto.randomBytes(2).toString('hex')}`;
}

/** Cifra una contraseña para guardarla en reposo (AES-256-GCM). */
function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', credentialKey(), iv);
  const ct = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${ct.toString('base64')}`;
}

/** Descifra un blob de `encryptSecret`. Devuelve null si el blob es inválido. */
function decryptSecret(blob) {
  try {
    const [ivB64, tagB64, ctB64] = String(blob).split('.');
    if (!ivB64 || !tagB64 || !ctB64) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', credentialKey(), Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const pt = Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64')), decipher.final()]);
    return pt.toString('utf8');
  } catch {
    return null;
  }
}

module.exports = {
  generateReadablePassword,
  hashPassword,
  verifyPassword,
  generateStudentUsername,
  encryptSecret,
  decryptSecret,
};
