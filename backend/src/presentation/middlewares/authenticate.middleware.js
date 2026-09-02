'use strict';

const { AuthKnexRepository } = require('../../infrastructure/auth/AuthKnexRepository');

const defaultRepo = new AuthKnexRepository();

/**
 * Middleware: valida el token de sesión enviado en `Authorization: Bearer <token>`.
 *
 * Inyecta `req.user` con la forma que espera el resto de la app:
 *   { id, dbId, uid, email, role, schoolId, firstName, lastName }
 *
 * `dbId` / `uid` / `id` son el mismo UUID interno de PostgreSQL (users.id).
 * Se mantienen los tres alias por compatibilidad con el código existente.
 */
function makeAuthenticate(authRepo = defaultRepo) {
  return async function authenticate(req, res, next) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token de autorización requerido.' });
    }

    const rawToken = header.slice('Bearer '.length).trim();
    if (!rawToken) {
      return res.status(401).json({ error: 'Token de autorización requerido.' });
    }

    try {
      const session = await authRepo.findValidSession(rawToken);
      if (!session) {
        return res.status(401).json({ error: 'Sesión inválida o expirada. Inicia sesión nuevamente.' });
      }

      req.user = {
        id:        session.user_id,
        dbId:      session.user_id,
        uid:       session.user_id,
        email:     session.email,
        role:      session.role,
        schoolId:  session.school_id,
        firstName: session.first_name,
        lastName:  session.last_name,
      };
      req.sessionToken = rawToken;

      // No bloquea la respuesta: actualiza last_used_at en segundo plano.
      authRepo.touchSession(session.session_id).catch(() => {});

      next();
    } catch (err) {
      next(err);
    }
  };
}

const authenticate = makeAuthenticate();

module.exports = { authenticate, makeAuthenticate };
