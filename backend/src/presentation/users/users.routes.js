'use strict';

const router  = require('express').Router();
const { auth }  = require('../middlewares/authMiddlewares');
const { roles } = require('../middlewares/roles.middleware');
const { validate }            = require('../middlewares/validate.middleware');
const db                      = require('../../infrastructure/database/knex/config');
const { z }                   = require('zod');
const { authRepo, requestMagicLinkUseCase } = require('../auth/auth.container');
const { assignableRoles } = require('../../domain/users/roleHierarchy');

// ─── Helpers ──────────────────────────────────────────────────────────────────

const clientIp  = (req) => (req.headers['x-forwarded-for'] || req.ip || '').toString().split(',')[0].trim();
const userAgent = (req) => (req.headers['user-agent'] || '').toString();

/** Envía un enlace de acceso al usuario (best-effort, no interrumpe el flujo). */
async function sendAccessLink(req, email) {
  try {
    return await requestMagicLinkUseCase.execute({ email, ip: clientIp(req), userAgent: userAgent(req) });
  } catch {
    return { sent: false };
  }
}

// ─── Schemas ──────────────────────────────────────────────────────────────────

const AssignmentSchema = z.object({
  classroomId: z.string().uuid(),
  subjectId:   z.string().uuid(),
});

const CreateUserSchema = z.object({
  firstName:      z.string().min(2).max(100),
  lastName:       z.string().min(2).max(100),
  documentNumber: z.string().min(5).max(20),
  email:          z.string().email(),
  role:           z.enum(['school_admin', 'coordinator', 'teacher']),
  phoneWhatsapp:  z.string().max(20).optional().nullable(),
  assignments:    z.array(AssignmentSchema).optional(),
});

const UpdateUserSchema = z.object({
  firstName:      z.string().min(2).max(100).optional(),
  lastName:       z.string().min(2).max(100).optional(),
  phoneWhatsapp:  z.string().max(20).optional().nullable(),
  role:           z.enum(['school_admin', 'coordinator', 'teacher']).optional(),
  assignments:    z.array(AssignmentSchema).optional(),
});

// ─── GET /api/v1/users ────────────────────────────────────────────────────────
/**
 * Lista los usuarios de staff activos del colegio (docente/coordinador/admin) con asignaciones.
 */
router.get('/', ...auth, roles('school_admin', 'coordinator'), async (req, res, next) => {
  try {
    const users = await db('users')
      .where({ school_id: req.schoolId })
      .whereIn('role', ['school_admin', 'coordinator', 'teacher'])
      .select('id', 'first_name', 'last_name', 'email', 'role', 'phone_whatsapp', 'document_number', 'is_active', 'created_at')
      .orderBy([{ column: 'role' }, { column: 'last_name' }]);

    const teacherIds = users.filter(u => u.role === 'teacher').map(u => u.id);
    let assignmentsMap = {};

    if (teacherIds.length > 0) {
      const assignments = await db('teacher_assignments as ta')
        .join('academic_years as ay', 'ay.id', 'ta.academic_year_id')
        .join('classrooms as c',      'c.id',  'ta.classroom_id')
        .join('subjects as s',        's.id',  'ta.subject_id')
        .whereIn('ta.teacher_id', teacherIds)
        .where({ 'ta.school_id': req.schoolId, 'ay.is_active': true })
        .select('ta.teacher_id', 'ta.classroom_id', 'ta.subject_id', 'c.name as classroom_name', 's.name as subject_name');

      for (const a of assignments) {
        if (!assignmentsMap[a.teacher_id]) assignmentsMap[a.teacher_id] = [];
        assignmentsMap[a.teacher_id].push(a);
      }
    }

    res.json({ data: users.map(u => ({ ...u, assignments: assignmentsMap[u.id] || [] })) });
  } catch (err) { next(err); }
});

// ─── GET /api/v1/users/:id ────────────────────────────────────────────────────

router.get('/:id', ...auth, roles('school_admin', 'coordinator'), async (req, res, next) => {
  try {
    const user = await db('users')
      .where({ id: req.params.id, school_id: req.schoolId })
      .select('id', 'first_name', 'last_name', 'email', 'role', 'phone_whatsapp', 'is_active')
      .first();

    if (!user) return res.status(404).json({ error: 'Usuario no encontrado.' });

    const assignments = await db('teacher_assignments as ta')
      .join('academic_years as ay', 'ay.id', 'ta.academic_year_id')
      .join('classrooms as c',      'c.id',  'ta.classroom_id')
      .join('subjects as s',        's.id',  'ta.subject_id')
      .where({ 'ta.teacher_id': user.id, 'ta.school_id': req.schoolId, 'ay.is_active': true })
      .select('ta.classroom_id', 'ta.subject_id', 'c.name as classroom_name', 's.name as subject_name');

    res.json({ data: { ...user, assignments } });
  } catch (err) { next(err); }
});

// ─── POST /api/v1/users ───────────────────────────────────────────────────────
/**
 * Crea un usuario del colegio (docente / coordinador / admin).
 * Passwordless: se le envía un enlace de acceso al correo.
 */
router.post('/', ...auth, roles('school_admin', 'coordinator'), validate(CreateUserSchema), async (req, res, next) => {
  const { firstName, lastName, documentNumber, email, role, phoneWhatsapp, assignments = [] } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  if (!assignableRoles(req.user.role).includes(role)) {
    return res.status(403).json({ error: `No tiene permiso para crear usuarios con el rol "${role}".` });
  }

  try {
    const existing = await db('users').whereRaw('lower(email) = ?', [normalizedEmail]).first();
    if (existing) return res.status(409).json({ error: 'Ya existe un usuario con ese correo.' });

    const [newUser] = await db('users').insert({
      school_id:       req.schoolId,
      email:           normalizedEmail,
      first_name:      firstName,
      last_name:       lastName,
      role,
      phone_whatsapp:  phoneWhatsapp || null,
      document_number: documentNumber,
    }).returning(['id', 'first_name', 'last_name', 'email', 'role', 'is_active']);

    if (role === 'teacher' && assignments.length > 0) {
      await _replaceAssignments(newUser.id, assignments, req.schoolId);
    }

    const link = await sendAccessLink(req, normalizedEmail);

    res.status(201).json({
      data:    { ...newUser, assignments },
      message: 'Usuario creado. Se envió un enlace de acceso a su correo.',
      ...(link.devLink ? { devLink: link.devLink } : {}),
    });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un usuario con ese correo en la base de datos.' });
    next(err);
  }
});

// ─── PUT /api/v1/users/:id ────────────────────────────────────────────────────

router.put('/:id', ...auth, roles('school_admin', 'coordinator'), validate(UpdateUserSchema), async (req, res, next) => {
  const { firstName, lastName, phoneWhatsapp, role, assignments } = req.body;

  try {
    const user = await db('users').where({ id: req.params.id, school_id: req.schoolId }).first();
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado.' });

    const allowed = assignableRoles(req.user.role);
    if (req.user.dbId === req.params.id && role && role !== user.role) {
      return res.status(400).json({ error: 'No puede cambiar su propio rol.' });
    }
    if (!allowed.includes(user.role)) {
      return res.status(403).json({ error: 'No tiene permiso para editar a este usuario.' });
    }
    if (role && !allowed.includes(role)) {
      return res.status(403).json({ error: `No tiene permiso para asignar el rol "${role}".` });
    }

    const updates = {};
    if (firstName)                      updates.first_name     = firstName;
    if (lastName)                       updates.last_name      = lastName;
    if (phoneWhatsapp !== undefined)    updates.phone_whatsapp = phoneWhatsapp;
    if (role && role !== user.role)     updates.role           = role;

    if (Object.keys(updates).length > 0) {
      updates.updated_at = db.fn.now();
      await db('users').where({ id: user.id }).update(updates);
    }

    if (assignments !== undefined) {
      await _replaceAssignments(user.id, assignments, req.schoolId);
    }

    const updated = await db('users')
      .where({ id: user.id })
      .select('id', 'first_name', 'last_name', 'email', 'role', 'phone_whatsapp', 'is_active')
      .first();

    res.json({ data: updated });
  } catch (err) { next(err); }
});

// ─── POST /api/v1/users/:id/send-link ────────────────────────────────────────

router.post('/:id/send-link', ...auth, roles('school_admin', 'coordinator'), async (req, res, next) => {
  try {
    const user = await db('users')
      .where({ id: req.params.id, school_id: req.schoolId })
      .select('email', 'first_name', 'last_name', 'role', 'is_active')
      .first();
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado.' });
    if (!assignableRoles(req.user.role).includes(user.role)) {
      return res.status(403).json({ error: 'No tiene permiso para gestionar a este usuario.' });
    }
    if (!user.is_active) return res.status(400).json({ error: 'La cuenta está desactivada.' });

    const result = await sendAccessLink(req, user.email);
    res.json({
      message: `Enlace de acceso enviado a ${user.first_name} ${user.last_name} (${user.email}).`,
      ...(result.devLink ? { devLink: result.devLink } : {}),
    });
  } catch (err) { next(err); }
});

// ─── DELETE /api/v1/users/:id  (soft delete + revoca sesiones) ───────────────

router.delete('/:id', ...auth, roles('school_admin'), async (req, res, next) => {
  try {
    const user = await db('users')
      .where({ id: req.params.id, school_id: req.schoolId })
      .select('first_name', 'last_name', 'is_active')
      .first();
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado.' });
    if (req.user.dbId === req.params.id) return res.status(400).json({ error: 'No puede desactivar su propia cuenta.' });

    const newState = !user.is_active;
    await db('users').where({ id: req.params.id }).update({ is_active: newState });
    if (!newState) await authRepo.revokeAllUserSessions(req.params.id);

    res.json({
      message:   newState ? `${user.first_name} ${user.last_name} reactivado.` : `${user.first_name} ${user.last_name} desactivado.`,
      is_active: newState,
    });
  } catch (err) { next(err); }
});

// ─── Helper ───────────────────────────────────────────────────────────────────

async function _replaceAssignments(teacherId, assignments, schoolId) {
  const activeYear = await db('academic_years')
    .where({ school_id: schoolId, is_active: true })
    .select('id')
    .first();
  if (!activeYear) return;

  await db('teacher_assignments')
    .where({ teacher_id: teacherId, school_id: schoolId, academic_year_id: activeYear.id })
    .delete();

  if (assignments.length > 0) {
    const rows = assignments.map(a => ({
      teacher_id:       teacherId,
      classroom_id:     a.classroomId,
      subject_id:       a.subjectId,
      school_id:        schoolId,
      academic_year_id: activeYear.id,
    }));
    await db('teacher_assignments').insert(rows);
  }
}

module.exports = router;
