'use strict';

const {
  generateRawToken,
  expiryFromMinutes,
} = require('../../domain/auth/tokens');
const { renderMagicLinkEmail } = require('../../infrastructure/email/magicLinkEmail');

/**
 * Caso de uso: solicitar un enlace de acceso (magic link).
 *
 * Diseño anti-enumeración: la respuesta es siempre la misma exista o no la cuenta.
 * El enlace solo se envía si hay un usuario activo con ese email / documento.
 */
class RequestMagicLinkUseCase {
  /**
   * @param {object} deps
   * @param {import('../../infrastructure/auth/AuthKnexRepository').AuthKnexRepository} deps.authRepo
   * @param {{ send: Function }} deps.emailAdapter
   * @param {object} deps.config  - src/config/auth
   * @param {Console} [deps.logger]
   */
  constructor({ authRepo, emailAdapter, config, logger = console }) {
    this.authRepo = authRepo;
    this.emailAdapter = emailAdapter;
    this.config = config;
    this.logger = logger;
  }

  /**
   * @param {object} params
   * @param {string} [params.email]
   * @param {string} [params.ip]
   * @param {string} [params.userAgent]
   * @returns {Promise<{ sent: boolean, devLink?: string }>}
   */
  async execute({ email, ip, userAgent } = {}) {
    const user = email ? await this.authRepo.findActiveUserByEmail(email) : null;

    if (!user) return { sent: false };

    const rawToken  = generateRawToken();
    const expiresAt = expiryFromMinutes(this.config.linkTtlMinutes);

    await this.authRepo.invalidatePendingLoginTokens(user.id);
    await this.authRepo.createLoginToken({ userId: user.id, rawToken, expiresAt, ip, userAgent });

    const link = this.config.buildVerifyUrl(rawToken);
    const { subject, html, text } = renderMagicLinkEmail({
      link,
      firstName:   user.first_name,
      ttlMinutes:  this.config.linkTtlMinutes,
    });

    let delivered = false;
    try {
      await this.emailAdapter.send({ from: this.config.mailFrom, to: user.email, subject, html, text });
      delivered = true;
    } catch (err) {
      // Nunca propagamos el fallo al cliente (evita enumeración de cuentas y
      // caídas por un SMTP intermitente); queda registrado para diagnóstico.
      this.logger.error(`[auth] Falló el envío del magic link a ${user.email}: ${err.message}`);
    }

    if (this.config.devEchoLink) {
      this.logger.warn(`[auth] Magic link (solo dev) para ${user.email}: ${link}`);
      return { sent: true, delivered, devLink: link };
    }
    return { sent: true, delivered };
  }
}

module.exports = { RequestMagicLinkUseCase };
