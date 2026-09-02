'use strict';

const { VerifyMagicLinkUseCase } = require('../../application/auth/VerifyMagicLinkUseCase');

const config = { sessionTtlDays: 30 };

function makeUC(overrides = {}) {
  const authRepo = {
    consumeLoginToken: jest.fn(),
    createSession:     jest.fn().mockResolvedValue({ id: 's1' }),
    ...overrides,
  };
  return { uc: new VerifyMagicLinkUseCase({ authRepo, config }), authRepo };
}

describe('VerifyMagicLinkUseCase', () => {
  test('sin token → ValidationError', async () => {
    const { uc } = makeUC();
    await expect(uc.execute({})).rejects.toMatchObject({ name: 'ValidationError' });
  });

  test('token inválido/expirado → ValidationError', async () => {
    const { uc, authRepo } = makeUC();
    authRepo.consumeLoginToken.mockResolvedValue(null);
    await expect(uc.execute({ token: 'x'.repeat(30) })).rejects.toMatchObject({ name: 'ValidationError' });
    expect(authRepo.createSession).not.toHaveBeenCalled();
  });

  test('token válido → crea sesión y devuelve token + perfil público', async () => {
    const { uc, authRepo } = makeUC();
    authRepo.consumeLoginToken.mockResolvedValue({
      id: 'u1', email: 'ana@test.co', first_name: 'Ana', last_name: 'Ruiz',
      role: 'coordinator', school_id: 'school-1',
    });

    const out = await uc.execute({ token: 'y'.repeat(30), ip: '9.9.9.9' });

    expect(authRepo.createSession).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1', ip: '9.9.9.9' }));
    expect(out.token).toEqual(expect.any(String));
    expect(out.user).toEqual({
      id: 'u1', email: 'ana@test.co', firstName: 'Ana', lastName: 'Ruiz',
      role: 'coordinator', schoolId: 'school-1',
    });
  });
});
