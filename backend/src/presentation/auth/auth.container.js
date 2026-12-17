'use strict';

/**
 * Punto único de cableado (DI) del módulo de autenticación.
 * El middleware y las rutas importan desde aquí para compartir instancias.
 */
const { AuthKnexRepository }       = require('../../infrastructure/auth/AuthKnexRepository');
const { createEmailAdapter }       = require('../../infrastructure/email/emailAdapter');
const { RequestMagicLinkUseCase }  = require('../../application/auth/RequestMagicLinkUseCase');
const { VerifyMagicLinkUseCase }   = require('../../application/auth/VerifyMagicLinkUseCase');
const { StudentLoginUseCase }      = require('../../application/auth/StudentLoginUseCase');
const config                       = require('../../config/auth');

const authRepo     = new AuthKnexRepository();
const emailAdapter = createEmailAdapter();

const requestMagicLinkUseCase = new RequestMagicLinkUseCase({ authRepo, emailAdapter, config });
const verifyMagicLinkUseCase  = new VerifyMagicLinkUseCase({ authRepo, config });
const studentLoginUseCase     = new StudentLoginUseCase({ authRepo, config });

module.exports = {
  authRepo,
  config,
  emailAdapter,
  requestMagicLinkUseCase,
  verifyMagicLinkUseCase,
  studentLoginUseCase,
};
