'use strict';

/**
 * Punto único de cableado (DI) del módulo de autenticación.
 * El middleware y las rutas importan desde aquí para compartir instancias.
 */
const { AuthKnexRepository }       = require('../../infrastructure/auth/AuthKnexRepository');
const { NodemailerEmailAdapter }   = require('../../infrastructure/email/NodemailerEmailAdapter');
const { RequestMagicLinkUseCase }  = require('../../application/auth/RequestMagicLinkUseCase');
const { VerifyMagicLinkUseCase }   = require('../../application/auth/VerifyMagicLinkUseCase');
const config                       = require('../../config/auth');

const authRepo     = new AuthKnexRepository();
const emailAdapter = new NodemailerEmailAdapter();

const requestMagicLinkUseCase = new RequestMagicLinkUseCase({ authRepo, emailAdapter, config });
const verifyMagicLinkUseCase  = new VerifyMagicLinkUseCase({ authRepo, config });

module.exports = {
  authRepo,
  config,
  requestMagicLinkUseCase,
  verifyMagicLinkUseCase,
};
