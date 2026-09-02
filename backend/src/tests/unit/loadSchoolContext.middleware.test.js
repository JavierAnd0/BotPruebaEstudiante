'use strict';

// Mock del knex config para no abrir conexión real.
const mockFirst = jest.fn();
jest.mock('../../infrastructure/database/knex/config', () => {
  const qb = {
    where:  jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    first:  () => mockFirst(),
  };
  return jest.fn(() => qb);
});

const { loadSchoolContext } = require('../../presentation/middlewares/loadSchoolContext.middleware');

describe('loadSchoolContext', () => {
  beforeEach(() => jest.clearAllMocks());

  test('sin req.schoolId → req.school = null y next()', async () => {
    const req = {};
    const next = jest.fn();
    await loadSchoolContext(req, {}, next);
    expect(req.school).toBeNull();
    expect(next).toHaveBeenCalledWith();
  });

  test('con schoolId → carga la fila en req.school', async () => {
    mockFirst.mockResolvedValue({ id: 's1', name: 'X', subscription_status: 'active', enabled_modules: ['grades'] });
    const req = { schoolId: 's1' };
    await loadSchoolContext(req, {}, jest.fn());
    expect(req.school).toMatchObject({ id: 's1', enabled_modules: ['grades'] });
  });

  test('enabled_modules no-array → fallback a todos los módulos', async () => {
    mockFirst.mockResolvedValue({ id: 's1', enabled_modules: null });
    const req = { schoolId: 's1' };
    await loadSchoolContext(req, {}, jest.fn());
    expect(Array.isArray(req.school.enabled_modules)).toBe(true);
    expect(req.school.enabled_modules).toContain('grades');
  });

  test('colegio inexistente → req.school = null', async () => {
    mockFirst.mockResolvedValue(undefined);
    const req = { schoolId: 'ghost' };
    await loadSchoolContext(req, {}, jest.fn());
    expect(req.school).toBeNull();
  });

  test('error de DB → next(err)', async () => {
    const boom = new Error('db');
    mockFirst.mockRejectedValue(boom);
    const next = jest.fn();
    await loadSchoolContext({ schoolId: 's1' }, {}, next);
    expect(next).toHaveBeenCalledWith(boom);
  });
});
