'use strict';

const router   = require('express').Router();
const { auth }  = require('../middlewares/authMiddlewares');
const { roles } = require('../middlewares/roles.middleware');
const { validate } = require('../middlewares/validate.middleware');
const {
  CreateStudentSchema,
  UpdateStudentSchema,
  EnrollSchema,
  StudentQuerySchema,
} = require('./students.schema');
const db = require('../../infrastructure/database/knex/config');
const { authRepo } = require('../auth/auth.container');

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Convierte un objeto de body a columnas de BD para insert/update */
function toDbColumns(body) {
  const map = {
    firstName:            'first_name',
    lastName:             'last_name',
    documentType:         'document_type',
    documentNumber:       'document_number',
    dateOfBirth:          'date_of_birth',
    gender:               'gender',
    parentName:           'parent_name',
    parentEmail:          'parent_email',
    parentPhone:          'parent_phone',
    parentDocumentNumber: 'parent_document_number',
  };
  const cols = {};
  for (const [jsKey, dbCol] of Object.entries(map)) {
    if (body[jsKey] !== undefined) {
      cols[dbCol] = body[jsKey] ?? null;
    }
  }
  return cols;
}

// ─── GET /api/v1/students ─────────────────────────────────────────────────────
/**
 * Lista paginada de estudiantes con búsqueda server-side.
 * ?classroomId= &academicYearId= &includeInactive= &page= &limit= &search=
 */
router.get('/',
  ...auth,
  roles('teacher', 'coordinator', 'school_admin'),
  validate(StudentQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const { classroomId, academicYearId, includeInactive, page, limit, search } = req.query;
      const offset = (page - 1) * limit;

      let query = db('students as s').where('s.school_id', req.schoolId);

      if (!includeInactive) query = query.where('s.is_active', true);

      if (classroomId) {
        query = query
          .join('student_classroom as sc', 'sc.student_id', 's.id')
          .where('sc.classroom_id', classroomId)
          .where('sc.enrollment_status', 'active');
        if (academicYearId) query = query.where('sc.academic_year_id', academicYearId);
      }

      if (search) {
        const term = `%${search}%`;
        query = query.where((qb) =>
          qb
            .whereILike('s.first_name',      term)
            .orWhereILike('s.last_name',      term)
            .orWhereILike('s.document_number', term)
        );
      }

      // Total para paginación (sin limit/offset)
      const countQuery = query.clone().count('s.id as total').first();
      const [{ total }, students] = await Promise.all([
        countQuery,
        query
          .clone()
          .leftJoin('users as acc', function () {
            this.on('acc.student_id', 's.id').andOnVal('acc.role', 'student');
          })
          .select(
            's.id', 's.first_name', 's.last_name', 's.document_type', 's.document_number',
            's.date_of_birth', 's.gender', 's.is_active', 's.enrollment_date',
            's.parent_name', 's.parent_email', 's.parent_phone', 's.parent_document_number',
            's.created_at', 's.updated_at',
            'acc.username'
          )
          .orderBy('s.last_name', 'asc')
          .orderBy('s.first_name', 'asc')
          .limit(limit)
          .offset(offset),
      ]);

      res.json({
        data: students,
        meta: {
          total:    parseInt(total, 10),
          page,
          limit,
          pages:    Math.ceil(parseInt(total, 10) / limit),
        },
      });
    } catch (err) { next(err); }
  }
);

// ─── GET /api/v1/students/:id ─────────────────────────────────────────────────

router.get('/:id',
  ...auth,
  roles('teacher', 'coordinator', 'school_admin'),
  async (req, res, next) => {
    try {
      const student = await db('students')
        .where({ id: req.params.id, school_id: req.schoolId })
        .first();
      if (!student) return res.status(404).json({ error: 'Estudiante no encontrado.' });
      res.json({ data: student });
    } catch (err) { next(err); }
  }
);

// ─── POST /api/v1/students ────────────────────────────────────────────────────

router.post('/',
  ...auth,
  roles('school_admin', 'coordinator'),
  validate(CreateStudentSchema),
  async (req, res, next) => {
    try {
      const docType  = req.body.documentType  || 'TI';
      const docNum   = req.body.documentNumber.trim();
      const parentDoc = req.body.parentDocumentNumber?.trim() || null;

      // 1. Verificar unicidad del documento del estudiante
      const dup = await db('students')
        .where({ school_id: req.schoolId, document_type: docType, document_number: docNum })
        .first('id');
      if (dup) {
        return res.status(409).json({
          error: `Ya existe un estudiante con ${docType} ${docNum} en este colegio.`,
          field: 'documentNumber',
        });
      }

      // 2. Verificar que el documento del acudiente no corresponda a un estudiante registrado
      if (parentDoc) {
        const clash = await db('students')
          .where({ school_id: req.schoolId })
          .whereRaw('document_number = ?', [parentDoc])
          .first('id', 'first_name', 'last_name', 'document_type');
        if (clash) {
          return res.status(422).json({
            error: `El documento del acudiente (${parentDoc}) pertenece a un estudiante ya registrado: ${clash.first_name} ${clash.last_name} (${clash.document_type} ${parentDoc}).`,
            field: 'parentDocumentNumber',
          });
        }
      }

      // La cuenta de acceso del estudiante la genera el superadministrador
      // (Superadmin → colegio → Credenciales de estudiantes).
      const [student] = await db('students')
        .insert({ school_id: req.schoolId, ...toDbColumns(req.body) })
        .returning('*');
      res.status(201).json({ data: student });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'Ya existe un estudiante con ese número de documento.' });
      }
      next(err);
    }
  }
);

// ─── PUT /api/v1/students/:id ─────────────────────────────────────────────────

router.put('/:id',
  ...auth,
  roles('school_admin', 'coordinator'),
  validate(UpdateStudentSchema),
  async (req, res, next) => {
    try {
      const current = await db('students')
        .where({ id: req.params.id, school_id: req.schoolId })
        .first();
      if (!current) return res.status(404).json({ error: 'Estudiante no encontrado.' });

      // Valores resultantes tras el update (mezcla de lo que viene y lo que ya existe)
      const docType  = req.body.documentType   ?? current.document_type;
      const docNum   = (req.body.documentNumber ?? current.document_number).trim();
      const parentDoc = req.body.parentDocumentNumber !== undefined
        ? (req.body.parentDocumentNumber?.trim() || null)
        : current.parent_document_number;

      // 1. Unicidad del documento del estudiante (excluyendo el propio registro)
      if (req.body.documentNumber !== undefined || req.body.documentType !== undefined) {
        const dup = await db('students')
          .where({ school_id: req.schoolId, document_type: docType, document_number: docNum })
          .whereNot('id', req.params.id)
          .first('id');
        if (dup) {
          return res.status(409).json({
            error: `Ya existe otro estudiante con ${docType} ${docNum} en este colegio.`,
            field: 'documentNumber',
          });
        }
      }

      // 2. El documento del acudiente no puede corresponder a otro estudiante
      if (parentDoc && req.body.parentDocumentNumber !== undefined) {
        const clash = await db('students')
          .where({ school_id: req.schoolId })
          .whereRaw('document_number = ?', [parentDoc])
          .whereNot('id', req.params.id)
          .first('id', 'first_name', 'last_name', 'document_type');
        if (clash) {
          return res.status(422).json({
            error: `El documento del acudiente (${parentDoc}) pertenece a un estudiante ya registrado: ${clash.first_name} ${clash.last_name} (${clash.document_type} ${parentDoc}).`,
            field: 'parentDocumentNumber',
          });
        }
      }

      // Nota: el `username` de la cuenta NO se re-genera si cambia el documento;
      // se mantiene estable para no invalidar accesos ya entregados a las familias.
      const [student] = await db('students')
        .where({ id: req.params.id, school_id: req.schoolId })
        .update(toDbColumns(req.body))
        .returning('*');
      res.json({ data: student });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'Ya existe un estudiante con ese número de documento.' });
      }
      next(err);
    }
  }
);

// ─── DELETE /api/v1/students/:id  (soft delete — toggle is_active) ────────────

router.delete('/:id',
  ...auth,
  roles('school_admin'),
  async (req, res, next) => {
    try {
      const student = await db('students')
        .where({ id: req.params.id, school_id: req.schoolId })
        .first();
      if (!student) return res.status(404).json({ error: 'Estudiante no encontrado.' });

      const nextActive = !student.is_active;
      const [updated] = await db('students')
        .where({ id: req.params.id, school_id: req.schoolId })
        .update({ is_active: nextActive })
        .returning('*');

      // La cuenta de acceso del estudiante sigue el mismo estado que el estudiante.
      const account = await db('users')
        .where({ student_id: req.params.id, role: 'student' })
        .first('id');
      if (account) {
        await db('users').where({ id: account.id }).update({ is_active: nextActive });
        if (!nextActive) await authRepo.revokeAllUserSessions(account.id);
      }

      res.json({ data: updated });
    } catch (err) { next(err); }
  }
);

// ─── POST /api/v1/students/:id/enroll ────────────────────────────────────────

router.post('/:id/enroll',
  ...auth,
  roles('school_admin', 'coordinator'),
  validate(EnrollSchema),
  async (req, res, next) => {
    try {
      const { classroomId, academicYearId } = req.body;

      const [classroom, student] = await Promise.all([
        db('classrooms').where({ id: classroomId, school_id: req.schoolId }).first(),
        db('students').where({ id: req.params.id, school_id: req.schoolId }).first(),
      ]);

      if (!classroom) return res.status(404).json({ error: 'Grupo no encontrado.' });
      if (!student)   return res.status(404).json({ error: 'Estudiante no encontrado.' });

      const [enrollment] = await db('student_classroom')
        .insert({
          student_id:        req.params.id,
          classroom_id:      classroomId,
          academic_year_id:  academicYearId,
          enrollment_status: 'active',
        })
        .onConflict(['student_id', 'classroom_id', 'academic_year_id'])
        .merge({ enrollment_status: 'active' })
        .returning('*');

      res.status(201).json({ data: enrollment });
    } catch (err) { next(err); }
  }
);

module.exports = router;
