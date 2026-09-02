'use strict';

const router = require('express').Router();
const { authFor }  = require('../middlewares/authMiddlewares');
const attendanceAuth = authFor('attendance');
const { roles } = require('../middlewares/roles.middleware');
const { validate }               = require('../middlewares/validate.middleware');
const {
  BulkAttendanceSchema,
  UpdateAttendanceSchema,
} = require('./attendance.schema');
const ctrl = require('./attendance.controller');
const { requireOpenPeriod } = require('../middlewares/requireOpenPeriod.middleware');
const db = require('../../infrastructure/database/knex/config');

/**
 * POST /api/v1/attendance/bulk
 * SOLO el docente registra asistencia (1 request por día).
 * El coordinador / rector solo monitorean vía GET /overview y GET /alerts.
 */
router.post(
  '/bulk',
  ...attendanceAuth,
  roles('teacher'),
  validate(BulkAttendanceSchema),
  requireOpenPeriod,
  ctrl.bulkRecord
);

/**
 * GET /api/v1/attendance
 * ?classroomId=&date=       → vista del día para un grupo
 * ?studentId=&periodId=     → historial de un estudiante
 */
router.get(
  '/',
  ...attendanceAuth,
  roles('teacher', 'school_admin'),
  ctrl.getAttendance
);

/**
 * GET /api/v1/attendance/summary
 * ?classroomId=&periodId= → resumen del período para un grupo
 */
router.get(
  '/summary',
  ...attendanceAuth,
  roles('teacher', 'school_admin'),
  ctrl.getSummary
);

/**
 * GET /api/v1/attendance/dashboard/teacher
 * Dashboard del docente: métricas de sus grupos
 * ?periodId= → período activo
 */
router.get(
  '/dashboard/teacher',
  ...attendanceAuth,
  roles('teacher'),
  ctrl.getTeacherDashboard
);

/**
 * GET /api/v1/attendance/alerts
 * Estudiantes con inasistencias injustificadas excesivas
 * ?periodId=&threshold=3
 */
router.get(
  '/alerts',
  ...attendanceAuth,
  roles('coordinator', 'school_admin'),
  ctrl.getAlerts
);

/**
 * GET /api/v1/attendance/overview?periodId=
 * Panorama de asistencia del colegio para el coordinador (solo lectura):
 * KPIs globales + tasa por grupo.
 */
router.get(
  '/overview',
  ...attendanceAuth,
  roles('coordinator', 'school_admin'),
  ctrl.getOverview
);

/**
 * GET /api/v1/attendance/subjects-by-classroom
 * Materias que el docente autenticado dicta en un grupo específico.
 * Usado para poblar el selector de materia en el formulario de asistencia.
 * ?classroomId=
 */
router.get(
  '/subjects-by-classroom',
  ...attendanceAuth,
  roles('teacher', 'school_admin'),
  async (req, res, next) => {
    try {
      const { classroomId } = req.query;
      if (!classroomId) {
        return res.status(400).json({ error: 'classroomId es requerido.' });
      }

      let query = db('teacher_assignments as ta')
        .join('subjects as s', 's.id', 'ta.subject_id')
        .where({ 'ta.school_id': req.schoolId, 'ta.classroom_id': classroomId })
        .select('s.id', 's.name', 's.code', 's.area')
        .orderBy('s.name');

      // Docentes ven solo sus materias; coordinadores/admins ven todas las del grupo
      if (req.user.role === 'teacher') {
        query = query.where('ta.teacher_id', req.user.dbId);
      }

      const subjects = await query;
      res.json({ data: subjects });
    } catch (err) { next(err); }
  }
);

/**
 * PUT /api/v1/attendance/:id
 * Corregir o justificar un registro
 */
router.put(
  '/:id',
  ...attendanceAuth,
  roles('teacher'),
  validate(UpdateAttendanceSchema),
  ctrl.updateRecord
);

module.exports = router;
