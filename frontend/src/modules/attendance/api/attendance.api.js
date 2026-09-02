import apiClient from '../../../shared/api/client';

export const attendanceApi = {
  /** Registrar asistencia de un grupo completo */
  bulkRecord: (data) =>
    apiClient.post('/attendance/bulk', data),

  /** Vista del día: ?classroomId=&date=&subjectId= */
  getByClassroomAndDate: (classroomId, date, subjectId) =>
    apiClient.get('/attendance', { params: { classroomId, date, ...(subjectId ? { subjectId } : {}) } }),

  /** Materias del docente en un grupo */
  getSubjectsByClassroom: (classroomId) =>
    apiClient.get('/attendance/subjects-by-classroom', { params: { classroomId } }),

  /** Historial de un estudiante: ?studentId=&periodId= */
  getByStudentAndPeriod: (studentId, periodId) =>
    apiClient.get('/attendance', { params: { studentId, periodId } }),

  /** Resumen del período para un grupo */
  getSummary: (classroomId, periodId) =>
    apiClient.get('/attendance/summary', { params: { classroomId, periodId } }),

  /** Dashboard del docente */
  getTeacherDashboard: (periodId) =>
    apiClient.get('/attendance/dashboard/teacher', { params: { periodId } }),

  /** Alertas de inasistencias */
  getAlerts: (periodId, threshold = 3) =>
    apiClient.get('/attendance/alerts', { params: { periodId, threshold } }),

  /** Panorama de asistencia del colegio (coordinador, solo lectura) */
  getOverview: (periodId) =>
    apiClient.get('/attendance/overview', { params: { periodId } }),

  /** Actualizar/justificar un registro */
  update: (id, data) =>
    apiClient.put(`/attendance/${id}`, data),

  /** Calendario mensual: ?classroomId=&subjectId=&year=&month= */
  getCalendar: (classroomId, subjectId, year, month) =>
    apiClient.get('/attendance/calendar', {
      params: { classroomId, ...(subjectId ? { subjectId } : {}), year, month },
    }),
};
