'use strict';

const db = require('../../infrastructure/database/knex/config');
const { ALL_MODULES } = require('../../domain/schools/modules');

/**
 * Middleware: carga el colegio del request en `req.school`.
 *
 * Debe ejecutarse DESPUÉS de `tenantMiddleware` (que fija `req.schoolId`) y
 * ANTES de `subscriptionGuard` / `moduleGuard`, que consumen `req.school`.
 *
 * - Superadmin o rutas sin colegio → `req.school = null`.
 * - `enabled_modules` se normaliza a array (fallback: todos los módulos).
 */
async function loadSchoolContext(req, _res, next) {
  try {
    if (!req.schoolId) {
      req.school = null;
      return next();
    }

    const school = await db('schools')
      .where({ id: req.schoolId })
      .select('id', 'name', 'subscription_status', 'trial_ends_at', 'enabled_modules')
      .first();

    if (school) {
      school.enabled_modules = Array.isArray(school.enabled_modules)
        ? school.enabled_modules
        : ALL_MODULES;
    }

    req.school = school || null;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { loadSchoolContext };
