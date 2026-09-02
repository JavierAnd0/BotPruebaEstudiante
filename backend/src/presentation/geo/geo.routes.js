'use strict';

/**
 * Catálogo geográfico de Colombia (DIVIPOLA / DANE).
 * Dato global de referencia: solo requiere estar autenticado, no depende del colegio.
 */
const router = require('express').Router();
const { authenticate } = require('../middlewares/authenticate.middleware');
const db = require('../../infrastructure/database/knex/config');

const oneDay = 'public, max-age=86400';

// ─── GET /api/v1/geo/departments ───────────────────────────────────────────────
router.get('/departments', authenticate, async (_req, res, next) => {
  try {
    const departments = await db('divipola_departments')
      .select('code', 'name')
      .orderBy('name');
    res.set('Cache-Control', oneDay).json({ data: departments });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/v1/geo/departments/:code/municipalities ─────────────────────────
router.get('/departments/:code/municipalities', authenticate, async (req, res, next) => {
  try {
    const code = String(req.params.code).padStart(2, '0');

    const dept = await db('divipola_departments').where({ code }).first();
    if (!dept) return res.status(404).json({ error: 'Departamento no encontrado.' });

    const municipalities = await db('divipola_municipalities')
      .where({ department_code: code })
      .select('code', 'name')
      .orderBy('name');

    res.set('Cache-Control', oneDay).json({ data: municipalities });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
