'use strict';

const { generateRawToken, expiryFromDays } = require('../../domain/auth/tokens');
const { ValidationError } = require('../../presentation/middlewares/errorHandler.middleware');

/** Perfil público del usuario que se devuelve al frontend. */
function toPublicUser(user) {
  return {
    id:        user.id,
    email:     user.email,
    firstName: user.first_name,
    lastName:  user.last_name,
    role:      user.role,
    schoolId:  user.school_id,
  };
}

/**
 * Caso de uso: canjear un magic link por una sesión.
 */
class VerifyMagicLinkUseCase {
  constructor({ authRepo, config }) {
    this.authRepo = authRepo;
    this.config = config;
  }

  /**
   * @param {object} params
   * @param {string} params.token       - token crudo recibido del enlace
   * @param {string} [params.ip]
   * @param {string} [params.userAgent]
   * @returns {Promise<{ token: string, expiresAt: Date, user: object }>}
   */
  async execute({ token, ip, userAgent } = {}) {
    if (!token) throw new ValidationError('Enlace de acceso inválido.');

    const user = await this.authRepo.consumeLoginToken(token);
    if (!user) {
      throw new ValidationError('El enlace de acceso no es válido o ya expiró. Solicita uno nuevo.');
    }

    const sessionToken = generateRawToken();
    const expiresAt    = expiryFromDays(this.config.sessionTtlDays);

    await this.authRepo.createSession({
      userId: user.id,
      rawToken: sessionToken,
      expiresAt,
      ip,
      userAgent,
    });

    return { token: sessionToken, expiresAt, user: toPublicUser(user) };
  }
}

module.exports = { VerifyMagicLinkUseCase, toPublicUser };
