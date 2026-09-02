'use strict';

const { moduleGuard } = require('../../presentation/middlewares/moduleGuard.middleware');

function makeRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json   = jest.fn().mockReturnValue(res);
  return res;
}

describe('moduleGuard', () => {
  test('clave inválida → lanza al construir', () => {
    expect(() => moduleGuard('inexistente')).toThrow(/módulo inválido/i);
  });

  test('sin req.school (superadmin) → next()', () => {
    const next = jest.fn();
    moduleGuard('grades')({ school: null }, makeRes(), next);
    expect(next).toHaveBeenCalledWith();
  });

  test('módulo habilitado → next()', () => {
    const next = jest.fn();
    moduleGuard('grades')({ school: { enabled_modules: ['grades', 'attendance'] } }, makeRes(), next);
    expect(next).toHaveBeenCalledWith();
  });

  test('módulo deshabilitado → 403 MODULE_DISABLED, no next()', () => {
    const res = makeRes();
    const next = jest.fn();
    moduleGuard('attendance')({ school: { enabled_modules: ['grades'] } }, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'MODULE_DISABLED' }));
    expect(next).not.toHaveBeenCalled();
  });

  test('enabled_modules ausente/no-array → 403', () => {
    const res = makeRes();
    moduleGuard('grades')({ school: { enabled_modules: null } }, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(403);
  });
});
