'use strict';

/** Grupo con tasa de asistencia por debajo de este % cuenta como "en alerta". */
const RATE_ALERT_THRESHOLD = 90;
/** Estudiante con esta cantidad de inasistencias injustificadas cuenta como "en alerta". */
const ABSENCE_ALERT_THRESHOLD = 3;

/**
 * Caso de uso: panorama de asistencia del colegio para el coordinador.
 * Solo lectura — el coordinador no registra asistencia, solo monitorea.
 */
class GetAttendanceOverviewUseCase {
  /**
   * @param {import('../../domain/attendance/AttendanceRepository').AttendanceRepository} attendanceRepo
   */
  constructor(attendanceRepo) {
    this.attendanceRepo = attendanceRepo;
  }

  /**
   * @param {object} params
   * @param {string} params.schoolId
   * @param {string} params.periodId
   * @returns {Promise<{ kpis: object, classrooms: object[] }>}
   */
  async execute({ schoolId, periodId }) {
    if (!periodId) {
      const err = new Error('periodId es requerido.');
      err.name = 'ValidationError';
      throw err;
    }

    const [classrooms, studentsAtAlert] = await Promise.all([
      this.attendanceRepo.getSchoolOverview({ schoolId, periodId }),
      this.attendanceRepo.getStudentsWithExcessiveAbsences({
        schoolId, periodId, threshold: ABSENCE_ALERT_THRESHOLD,
      }),
    ]);

    const withRecords = classrooms.filter((c) => c.total_records > 0);
    const totalRecords = classrooms.reduce((s, c) => s + c.total_records, 0);
    const totalPresent = withRecords.reduce(
      (s, c) => s + (c.attendance_rate != null ? (c.attendance_rate / 100) * c.total_records : 0), 0,
    );

    const kpis = {
      overall_attendance_rate: totalRecords > 0
        ? Math.round((totalPresent * 1000) / totalRecords) / 10
        : null,
      total_unjustified: classrooms.reduce((s, c) => s + c.unjustified, 0),
      classrooms_below_threshold: withRecords.filter(
        (c) => c.attendance_rate != null && c.attendance_rate < RATE_ALERT_THRESHOLD,
      ).length,
      students_at_alert: studentsAtAlert.length,
      classrooms_total: classrooms.length,
    };

    return { kpis, classrooms };
  }
}

module.exports = {
  GetAttendanceOverviewUseCase,
  RATE_ALERT_THRESHOLD,
  ABSENCE_ALERT_THRESHOLD,
};
