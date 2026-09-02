'use strict';

const { GetAttendanceOverviewUseCase } = require('../../application/attendance/GetAttendanceOverviewUseCase');

function makeUC(overrides = {}) {
  const repo = {
    getSchoolOverview: jest.fn(),
    getStudentsWithExcessiveAbsences: jest.fn().mockResolvedValue([]),
    ...overrides,
  };
  return { uc: new GetAttendanceOverviewUseCase(repo), repo };
}

describe('GetAttendanceOverviewUseCase', () => {
  test('sin periodId → ValidationError', async () => {
    const { uc } = makeUC();
    await expect(uc.execute({ schoolId: 's1' })).rejects.toMatchObject({ name: 'ValidationError' });
  });

  test('agrega KPIs a partir de los grupos', async () => {
    const { uc } = makeUC({
      getSchoolOverview: jest.fn().mockResolvedValue([
        { classroom_id: 'a', attendance_rate: 95, unjustified: 2, total_records: 100, total_students: 20 },
        { classroom_id: 'b', attendance_rate: 80, unjustified: 9, total_records: 100, total_students: 20 },
        { classroom_id: 'c', attendance_rate: null, unjustified: 0, total_records: 0, total_students: 18 },
      ]),
      getStudentsWithExcessiveAbsences: jest.fn().mockResolvedValue([{ student_id: 'x' }, { student_id: 'y' }]),
    });

    const { kpis, classrooms } = await uc.execute({ schoolId: 's1', periodId: 'p1' });

    expect(classrooms).toHaveLength(3);
    expect(kpis.overall_attendance_rate).toBeCloseTo(87.5, 1);   // (95+80)/2 sobre 200 registros
    expect(kpis.total_unjustified).toBe(11);
    expect(kpis.classrooms_below_threshold).toBe(1);             // solo 'b' (<90), 'c' sin datos no cuenta
    expect(kpis.students_at_alert).toBe(2);
    expect(kpis.classrooms_total).toBe(3);
  });

  test('período sin datos → KPIs en cero / null', async () => {
    const { uc } = makeUC({
      getSchoolOverview: jest.fn().mockResolvedValue([
        { classroom_id: 'a', attendance_rate: null, unjustified: 0, total_records: 0, total_students: 20 },
      ]),
    });
    const { kpis } = await uc.execute({ schoolId: 's1', periodId: 'p1' });
    expect(kpis.overall_attendance_rate).toBeNull();
    expect(kpis.total_unjustified).toBe(0);
    expect(kpis.classrooms_below_threshold).toBe(0);
    expect(kpis.students_at_alert).toBe(0);
  });
});
