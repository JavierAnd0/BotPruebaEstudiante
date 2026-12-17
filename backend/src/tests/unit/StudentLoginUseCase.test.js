'use strict';

const { StudentLoginUseCase } = require('../../application/auth/StudentLoginUseCase');
const { hashPassword } = require('../../domain/auth/passwords');

const config = { sessionTtlDays: 30 };

function makeUC(overrides = {}) {
  const authRepo = {
    findActiveStudentUser: jest.fn(),
    createSession:         jest.fn().mockResolvedValue({ id: 's1' }),
    ...overrides,
  };
  return { uc: new StudentLoginUseCase({ authRepo, config }), authRepo };
}

describe('StudentLoginUseCase', () => {
  test('faltan datos → ValidationError genérico', async () => {
    const { uc } = makeUC();
    await expect(uc.execute({ schoolId: 's', username: 'u' })).rejects.toMatchObject({ name: 'ValidationError' });
  });

  test('usuario inexistente → ValidationError, sin sesión', async () => {
    const { uc, authRepo } = makeUC();
    authRepo.findActiveStudentUser.mockResolvedValue(null);
    await expect(uc.execute({ schoolId: 's1', username: 'nadie', password: 'x' }))
      .rejects.toMatchObject({ name: 'ValidationError' });
    expect(authRepo.createSession).not.toHaveBeenCalled();
  });

  test('contraseña incorrecta → ValidationError', async () => {
    const { uc, authRepo } = makeUC();
    authRepo.findActiveStudentUser.mockResolvedValue({
      id: 'u1', role: 'student', school_id: 's1',
      password_hash: await hashPassword('correcta'),
    });
    await expect(uc.execute({ schoolId: 's1', username: '123', password: 'incorrecta' }))
      .rejects.toMatchObject({ name: 'ValidationError' });
    expect(authRepo.createSession).not.toHaveBeenCalled();
  }, 15000);

  test('credenciales válidas → crea sesión y devuelve perfil público', async () => {
    const { uc, authRepo } = makeUC();
    authRepo.findActiveStudentUser.mockResolvedValue({
      id: 'u1', email: null, first_name: 'Juan', last_name: 'Pérez',
      role: 'student', school_id: 's1',
      password_hash: await hashPassword('abc123'),
    });

    const out = await uc.execute({ schoolId: 's1', username: '123', password: 'abc123', ip: '1.1.1.1' });

    expect(authRepo.createSession).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1', ip: '1.1.1.1' }));
    expect(out.token).toEqual(expect.any(String));
    expect(out.user).toMatchObject({ id: 'u1', role: 'student', schoolId: 's1', firstName: 'Juan' });
  }, 15000);
});
