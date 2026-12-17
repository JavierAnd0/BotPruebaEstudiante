'use strict';

/**
 * Portal del Estudiante — rutas privadas (role: student)
 *
 * Cada estudiante tiene una cuenta propia (users.student_id). El acudiente entra
 * con ese usuario y contraseña. Todas las rutas resuelven al estudiante de la
 * sesión; no hay parámetro :studentId.
 */

const router = require('express').Router();
const { authFor } = require('../middlewares/authMiddlewares');
const { roles }   = require('../middlewares/roles.middleware');
const db          = require('../../infrastructure/database/knex/config');

const studentAuth = [...authFor('portal'), roles('student')];

// ─── Helper: estudiante de la sesión ─────────────────────────────────────────

async function getSessionStudent(req) {
  return db('students as s')
    .join('users as u', function () {
      this.on('u.student_id', 's.id').andOnVal('u.role', 'student');
    })
    .where({ 'u.id': req.user.id, 's.school_id': req.schoolId, 's.is_active': true })
    .first('s.*');
}

// ─── GET /api/v1/portal/me ───────────────────────────────────────────────────
// Perfil del estudiante autenticado + grupo/grado/año activo.

router.get('/me', ...studentAuth, async (req, res, next) => {
  try {
    const student = await db('students as s')
      .join('users as u', function () {
        this.on('u.student_id', 's.id').andOnVal('u.role', 'student');
      })
      .leftJoin('student_classroom as sc', function () {
        this.on('sc.student_id', 's.id').andOn('sc.enrollment_status', db.raw("'active'"));
      })
      .leftJoin('classrooms as c', 'c.id', 'sc.classroom_id')
      .leftJoin('grade_levels as gl', 'gl.id', 'c.grade_level_id')
      .leftJoin('academic_years as ay', 'ay.id', 'sc.academic_year_id')
      .where({ 'u.id': req.user.id, 's.school_id': req.schoolId, 's.is_active': true })
      .where(function () {
        this.where('ay.is_active', true).orWhereNull('ay.id');
      })
      .first(
        's.id', 's.first_name', 's.last_name', 's.document_type', 's.document_number',
        's.date_of_birth', 's.gender',
        'c.id as classroom_id', 'c.name as classroom_name',
        'gl.name as grade_level_name',
        'ay.name as academic_year_name',
      );

    if (!student) return res.status(404).json({ error: 'Cuenta sin estudiante asociado.' });
    res.json({ data: student });
  } catch (err) { next(err); }
});

// ─── GET /api/v1/portal/periods ──────────────────────────────────────────────

router.get('/periods', ...studentAuth, async (req, res, next) => {
  try {
    const student = await getSessionStudent(req);
    if (!student) return res.status(403).json({ error: 'Acceso denegado.' });

    const periods = await db('periods as p')
      .join('academic_years as ay', 'ay.id', 'p.academic_year_id')
      .where({ 'p.school_id': req.schoolId, 'ay.is_active': true })
      .select('p.id', 'p.period_number', 'p.name', 'p.start_date', 'p.end_date',
              'p.weight_percent', 'p.is_closed', 'ay.name as academic_year_name')
      .orderBy('p.period_number');

    res.json({ data: periods });
  } catch (err) { next(err); }
});

// ─── GET /api/v1/portal/summary?periodId= ────────────────────────────────────
// Notas + asistencia del estudiante en un período dado.

router.get('/summary', ...studentAuth, async (req, res, next) => {
  try {
    const { periodId } = req.query;

    const student = await getSessionStudent(req);
    if (!student) return res.status(403).json({ error: 'Acceso denegado.' });

    let period;
    if (periodId) {
      period = await db('periods').where({ id: periodId, school_id: req.schoolId }).first();
    } else {
      period = await db('periods as p')
        .join('academic_years as ay', 'ay.id', 'p.academic_year_id')
        .where({ 'p.school_id': req.schoolId, 'ay.is_active': true, 'p.is_closed': false })
        .orderBy('p.period_number')
        .select('p.*')
        .first();
    }

    if (!period) return res.status(404).json({ error: 'No hay período disponible.' });

    const grades = await db('grades as g')
      .join('subjects as s', 's.id', 'g.subject_id')
      .where({ 'g.student_id': student.id, 'g.period_id': period.id, 'g.school_id': req.schoolId })
      .select(
        's.name as subject_name', 's.area as subject_area',
        'g.grade_value',
        'g.created_at as entered_at',
      )
      .orderBy(['s.area', 's.name']);

    const attendance = await db('attendance_period_summary')
      .where({ student_id: student.id, period_id: period.id, school_id: req.schoolId })
      .select(
        'total_days', 'present_count', 'absent_justified_count',
        'absent_unjustified_count', 'late_count', 'attendance_rate',
      )
      .first();

    const avg = grades.length
      ? (grades.reduce((sum, g) => sum + parseFloat(g.grade_value), 0) / grades.length).toFixed(1)
      : null;

    res.json({
      data: {
        student: {
          id: student.id,
          first_name: student.first_name,
          last_name: student.last_name,
        },
        period: {
          id: period.id,
          name: period.name,
          period_number: period.period_number,
          is_closed: period.is_closed,
        },
        grades,
        grade_average: avg ? parseFloat(avg) : null,
        attendance: attendance || null,
      },
    });
  } catch (err) { next(err); }
});

// ─── GET /api/v1/portal/report-cards ─────────────────────────────────────────
// Boletines generados para el estudiante.

router.get('/report-cards', ...studentAuth, async (req, res, next) => {
  try {
    const student = await getSessionStudent(req);
    if (!student) return res.status(403).json({ error: 'Acceso denegado.' });

    const reportCards = await db('report_cards as rc')
      .join('periods as p', 'p.id', 'rc.period_id')
      .join('academic_years as ay', 'ay.id', 'rc.academic_year_id')
      .where({ 'rc.student_id': student.id, 'rc.school_id': req.schoolId })
      .whereNotNull('rc.access_token')
      .select(
        'rc.id', 'rc.access_token', 'rc.pdf_url', 'rc.pdf_generated_at',
        'rc.access_token_expires_at',
        'p.name as period_name', 'p.period_number',
        'ay.name as academic_year_name',
      )
      .orderBy([{ column: 'ay.name', order: 'desc' }, { column: 'p.period_number', order: 'desc' }]);

    res.json({ data: reportCards });
  } catch (err) { next(err); }
});

module.exports = router;
