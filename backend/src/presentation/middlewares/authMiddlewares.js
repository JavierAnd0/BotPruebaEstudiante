'use strict';

/**
 * Cadenas de middlewares de autenticación para rutas protegidas.
 *
 * Orden:
 *   1. authenticate       — valida el token de sesión e inyecta req.user
 *   2. tenantMiddleware   — inyecta req.schoolId desde el rol / colegio del usuario
 *   3. loadSchoolContext  — carga req.school (incl. enabled_modules)
 *   4. moduleGuard(key)    — [solo authFor] bloquea si el módulo no está habilitado
 *   5. subscriptionGuard  — rechaza si la suscripción del colegio está inactiva
 *
 * Uso:
 *   const { auth } = require('../middlewares/authMiddlewares');
 *   router.get('/ruta', ...auth, roles('coordinator'), ctrl.handler);
 *
 *   const { authFor } = require('../middlewares/authMiddlewares');
 *   const gradesAuth = authFor('grades');
 *   router.post('/bulk', ...gradesAuth, roles('teacher'), ctrl.bulkSave);
 */
const { authenticate }       = require('./authenticate.middleware');
const { tenantMiddleware }   = require('./tenant.middleware');
const { loadSchoolContext }  = require('./loadSchoolContext.middleware');
const { moduleGuard }        = require('./moduleGuard.middleware');
const { subscriptionGuard }  = require('./subscriptionGuard.middleware');

const auth = [authenticate, tenantMiddleware, loadSchoolContext, subscriptionGuard];

/** Igual que `auth` pero exige que el colegio tenga habilitado `moduleKey`. */
function authFor(moduleKey) {
  return [authenticate, tenantMiddleware, loadSchoolContext, moduleGuard(moduleKey), subscriptionGuard];
}

module.exports = { auth, authFor };
