'use strict';

const router        = require('express').Router();
const { z }         = require('zod');
const { authenticate }         = require('../middlewares/authenticate.middleware');
const { tenantMiddleware }     = require('../middlewares/tenant.middleware');
const { roles }                = require('../middlewares/roles.middleware');
const { validate }             = require('../middlewares/validate.middleware');
const db                       = require('../../infrastructure/database/knex/config');
const { ALL_MODULES }          = require('../../domain/schools/modules');
const {
  authRepo,
  requestMagicLinkUseCase,
  verifyMagicLinkUseCase,
} = require('./auth.container');

// ─── Helpers ─────────────────────────────────────────────────────────────────

const clientIp = (req) => (req.headers['x-forwarded-for'] || req.ip || '').toString().split(',')[0].trim();
const userAgent = (req) => (req.headers['user-agent'] || '').toString();

/** Módulos habilitados para el colegio del usuario (todos si es superadmin / sin colegio). */
async function resolveModules(schoolId) {
  if (!schoolId) return ALL_MODULES;
  const school = await db('schools').where({ id: schoolId }).select('enabled_modules').first();
  return Array.isArray(school?.enabled_modules) ? school.enabled_modules : ALL_MODULES;
}

// ─── Schemas ─────────────────────────────────────────────────────────────────

const RequestLinkSchema = z.object({
  email:          z.string().email().optional(),
  documentNumber: z.string().min(4).max(30).optional(),
}).refine((d) => d.email || d.documentNumber, {
  message: 'Indica un correo electrónico o un número de documento.',
});

const VerifySchema = z.object({
  token: z.string().min(20),
});

const RegisterUserSchema = z.object({
  email:         z.string().email(),
  firstName:     z.string().min(2).max(100),
  lastName:      z.string().min(2).max(100),
  role:          z.enum(['superadmin', 'school_admin', 'coordinator', 'teacher']),
  schoolId:      z.string().uuid().nullable().optional(),
  phoneWhatsapp: z.string().max(20).optional().nullable(),
});

// ─── POST /api/v1/auth/request-link ──────────────────────────────────────────
/**
 * Solicita un enlace de acceso. Respuesta uniforme para no revelar si la cuenta existe.
 */
router.post('/request-link', validate(RequestLinkSchema), async (req, res, next) => {
  try {
    const { email, documentNumber } = req.body;
    const result = await requestMagicLinkUseCase.execute({
      email,
      documentNumber,
      ip:        clientIp(req),
      userAgent: userAgent(req),
    });

    res.json({
      message: 'Si la cuenta existe, enviamos un enlace de acceso al correo registrado.',
      ...(result.devLink ? { devLink: result.devLink } : {}),
    });
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/v1/auth/verify ───────────────────────────────────────────────
/**
 * Canjea el token del enlace por una sesión (token opaco para el header Authorization).
 */
router.post('/verify', validate(VerifySchema), async (req, res, next) => {
  try {
    const { token, expiresAt, user } = await verifyMagicLinkUseCase.execute({
      token:     req.body.token,
      ip:        clientIp(req),
      userAgent: userAgent(req),
    });
    const modules = await resolveModules(user.schoolId);
    res.json({ data: { token, expiresAt, user, modules } });
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/v1/auth/logout ───────────────────────────────────────────────

router.post('/logout', authenticate, async (req, res, next) => {
  try {
    await authRepo.revokeSession(req.sessionToken);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/v1/auth/me ────────────────────────────────────────────────────
/**
 * Perfil completo del usuario autenticado desde la DB.
 */
router.get('/me', authenticate, tenantMiddleware, async (req, res, next) => {
  try {
    const user = await db('users').where({ id: req.user.id }).first();
    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado. Contacte al administrador.' });
    }
    const { firebase_uid: _fb, ...safeUser } = user;
    const modules = await resolveModules(user.school_id);
    res.json({ data: { ...safeUser, modules } });
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/v1/auth/register-user ────────────────────────────────────────
/**
 * Superadmin / school_admin crea un usuario. Sin contraseña: se le envía
 * un enlace de acceso al correo indicado.
 * (school_admin solo puede crear dentro de su propio colegio.)
 */
router.post(
  '/register-user',
  authenticate,
  tenantMiddleware,
  roles('superadmin', 'school_admin'),
  validate(RegisterUserSchema),
  async (req, res, next) => {
    try {
      const { email, firstName, lastName, role, phoneWhatsapp } = req.body;

      let schoolId;
      if (req.user.role === 'superadmin') {
        schoolId = role === 'superadmin' ? null : (req.body.schoolId || null);
        if (role !== 'superadmin' && !schoolId) {
          return res.status(422).json({ error: 'schoolId es obligatorio para este rol.' });
        }
      } else {
        if (role === 'superadmin') {
          return res.status(403).json({ error: 'No puede crear usuarios superadmin.' });
        }
        schoolId = req.schoolId;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const existing = await db('users').whereRaw('lower(email) = ?', [normalizedEmail]).first();
      if (existing) {
        return res.status(409).json({ error: 'Ya existe un usuario con ese correo.' });
      }

      const [newUser] = await db('users').insert({
        school_id:      schoolId,
        email:          normalizedEmail,
        first_name:     firstName,
        last_name:      lastName,
        role,
        phone_whatsapp: phoneWhatsapp || null,
      }).returning(['id', 'email', 'first_name', 'last_name', 'role', 'school_id', 'is_active']);

      // Envía el primer enlace de acceso (best-effort).
      const link = await requestMagicLinkUseCase.execute({
        email:     normalizedEmail,
        ip:        clientIp(req),
        userAgent: userAgent(req),
      });

      res.status(201).json({
        data: newUser,
        message: 'Usuario creado. Se envió un enlace de acceso a su correo.',
        ...(link.devLink ? { devLink: link.devLink } : {}),
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
