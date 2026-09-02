'use strict';

const { MODULE_LABELS, isValidModule } = require('../../domain/schools/modules');

/**
 * Factory: genera un middleware que bloquea la ruta si el colegio del request
 * no tiene habilitado el módulo `key`.
 *
 * Debe ejecutarse DESPUÉS de `loadSchoolContext` (que fija `req.school`).
 * Sin `req.school` (superadmin / sin colegio) → deja pasar.
 *
 * @param {string} key - clave de módulo (ver src/domain/schools/modules.js)
 */
function moduleGuard(key) {
  if (!isValidModule(key)) {
    throw new Error(`moduleGuard: módulo inválido "${key}"`);
  }

  return (req, res, next) => {
    const school = req.school;
    if (!school) return next();

    if (!Array.isArray(school.enabled_modules) || !school.enabled_modules.includes(key)) {
      return res.status(403).json({
        error: `El módulo "${MODULE_LABELS[key]}" no está habilitado para este colegio.`,
        code:  'MODULE_DISABLED',
      });
    }
    next();
  };
}

module.exports = { moduleGuard };
