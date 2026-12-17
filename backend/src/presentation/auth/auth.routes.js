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
  config: authConfig,
  emailAdapter,
  requestMagicLinkUseCase,
  verifyMagicLinkUseCase,
  studentLoginUseCase,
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
  email: z.string().email(),
});

const VerifySchema = z.object({
  token: z.string().min(20),
});

const StudentLoginSchema = z.object({
  slug:     z.string().min(1).max(100),
  username: z.string().min(1).max(60),
  password: z.string().min(1).max(128),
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
    const result = await requestMagicLinkUseCase.execute({
      email:     req.body.email,
      ip:        clientIp(req),
      userAgent: userAgent(req),
    });

    res.json({
      message: 'Si la cuenta existe, enviamos un enlace de acceso al correo registrado.',
      // `delivered` solo en dev: en producción revelaría si la cuenta existe.
      ...(result.devLink ? { devLink: result.devLink, delivered: result.delivered } : {}),
    });
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/v1/auth/student-login ────────────────────────────────────────
/**
 * Login de estudiante: usuario + contraseña, con el colegio resuelto por el
 * slug de la URL de acceso (`/c/:slug`). Respuesta genérica ante cualquier fallo.
 */
router.post('/student-login', validate(StudentLoginSchema), async (req, res, next) => {
  try {
    const { slug, username, password } = req.body;

    const school = await db('schools')
      .whereRaw('lower(slug) = ?', [slug.trim().toLowerCase()])
      .first('id');
    if (!school) {
      return res.status(400).json({ error: 'Usuario o contraseña incorrectos.' });
    }

    const { token, expiresAt, user } = await studentLoginUseCase.execute({
      schoolId:  school.id,
      username,
      password,
      ip:        clientIp(req),
      userAgent: userAgent(req),
    });
    const modules = await resolveModules(user.schoolId);
    res.json({ data: { token, expiresAt, user, modules } });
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
    const { firebase_uid: _fb, password_hash: _pw, credential_secret: _cs, ...safeUser } = user;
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

// ─── GET /api/v1/auth/email-status ──────────────────────────────────────────
/** Superadmin: proveedor de correo activo y si la conexión/API responde. */
router.get('/email-status', authenticate, tenantMiddleware, roles('superadmin'), async (_req, res, next) => {
  try {
    let verified = null;
    let error = null;
    try {
      if (typeof emailAdapter.verify === 'function') { await emailAdapter.verify(); verified = true; }
    } catch (e) { verified = false; error = e.message; }

    res.json({
      data: {
        provider: emailAdapter.provider || 'unknown',
        from:     authConfig.mailFrom,
        verified,
        ...(error ? { error } : {}),
      },
    });
  } catch (err) { next(err); }
});

// ─── POST /api/v1/auth/email-test ───────────────────────────────────────────
/** Superadmin: envía un correo de prueba para validar la configuración. */
router.post(
  '/email-test',
  authenticate,
  tenantMiddleware,
  roles('superadmin'),
  validate(z.object({ to: z.string().email() })),
  async (req, res, next) => {
    try {
      const when = new Date().toLocaleString('es-CO');
      const result = await emailAdapter.send({
        from:    authConfig.mailFrom,
        to:      req.body.to,
        subject: 'Prueba de configuración de correo — SaasColegio',
        text:    `Este es un correo de prueba enviado desde el panel de superadministrador (${when}). Si lo recibiste, el envío de correos está configurado correctamente.`,
        html:    `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px;margin:0 auto;color:#1f2937;">
          <h2 style="font-size:18px;margin:0 0 12px;">Prueba de correo ✓</h2>
          <p style="font-size:14px;line-height:1.6;">Enviado desde el panel de superadministrador el ${when}.</p>
          <p style="font-size:14px;line-height:1.6;">Si recibiste este mensaje, el envío de enlaces de acceso y notificaciones está funcionando.</p>
        </div>`,
      });
      res.json({ data: { provider: emailAdapter.provider || 'unknown', to: req.body.to, result } });
    } catch (err) {
      res.status(502).json({ error: `El envío falló: ${err.message}` });
    }
  }
);

module.exports = router;
