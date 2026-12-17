'use strict';

const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

/**
 * Middlewares de seguridad HTTP:
 * - Helmet: headers de seguridad (X-Frame-Options, CSP, etc.)
 * - CORS: whitelist de orígenes permitidos
 * - Rate limiting: protección contra abuso y brute-force
 */

function getHelmet() {
  return helmet();
}

function getCors() {
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map(o => o.trim());

  return cors({
    origin: (origin, callback) => {
      // Permite requests sin origin (apps móviles, Postman en dev)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      callback(new Error(`CORS bloqueado para origen: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
}

/** Rate limiter general: 300 req/min por IP */
function getGeneralLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiadas solicitudes. Intente en un momento.' },
  });
}

/** Rate limiter para endpoints de IA: 20 req/min por IP */
function getAILimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Límite de generación IA alcanzado. Espere un momento.' },
  });
}

/** Rate limiter para login/auth: 10 req/min por IP (anti brute-force) */
function getAuthLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiados intentos. Espere un minuto.' },
  });
}

/**
 * Rate limiters para el login de estudiantes (se aplican ambos).
 *  - Por IP + colegio + usuario: frena la fuerza bruta sobre una cuenta sin que
 *    otra IP pueda bloquearla.
 *  - Por IP, más holgado: frena probar una contraseña contra muchos usuarios.
 *    Una sala de cómputo comparte IP, por eso el tope es alto.
 */
function getStudentLoginLimiter() {
  const common = {
    windowMs: 60 * 1000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiados intentos. Espere un minuto.' },
  };
  return [
    rateLimit({ ...common, max: 60 }),
    rateLimit({
      ...common,
      max: 8,
      keyGenerator: (req) => {
        const slug = String(req.body?.slug || '').trim().toLowerCase();
        const username = String(req.body?.username || '').trim().toLowerCase();
        return `${req.ip}:${slug}:${username}`;
      },
    }),
  ];
}

module.exports = { getHelmet, getCors, getGeneralLimiter, getAILimiter, getAuthLimiter, getStudentLoginLimiter };
