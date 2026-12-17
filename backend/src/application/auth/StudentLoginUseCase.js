'use strict';

const { generateRawToken, expiryFromDays } = require('../../domain/auth/tokens');
const { verifyPassword } = require('../../domain/auth/passwords');
const { toPublicUser } = require('./VerifyMagicLinkUseCase');
const { ValidationError } = require('../../presentation/middlewares/errorHandler.middleware');

const INVALID = 'Usuario o contraseña incorrectos.';

/**
 * Caso de uso: iniciar sesión de estudiante con usuario + contraseña.
 *
 * El colegio se resuelve fuera (por el slug de la URL) y llega como `schoolId`.
 * Respuesta genérica ante cualquier fallo para no revelar si el usuario existe.
 */
class StudentLoginUseCase {
  constructor({ authRepo, config }) {
    this.authRepo = authRepo;
    this.config = config;
  }

  /**
   * @param {object} params
   * @param {string} params.schoolId
   * @param {string} params.username
   * @param {string} params.password
   * @param {string} [params.ip]
   * @param {string} [params.userAgent]
   * @returns {Promise<{ token: string, expiresAt: Date, user: object }>}
   */
  async execute({ schoolId, username, password, ip, userAgent } = {}) {
    if (!schoolId || !username || !password) throw new ValidationError(INVALID);

    const user = await this.authRepo.findActiveStudentUser({ schoolId, username });
    const ok = await verifyPassword(password, user && user.password_hash);
    if (!user || !ok) throw new ValidationError(INVALID);

    const sessionToken = generateRawToken();
    const expiresAt = expiryFromDays(this.config.sessionTtlDays);

    await this.authRepo.createSession({ userId: user.id, rawToken: sessionToken, expiresAt, ip, userAgent });

    return { token: sessionToken, expiresAt, user: toPublicUser(user) };
  }
}

module.exports = { StudentLoginUseCase };
