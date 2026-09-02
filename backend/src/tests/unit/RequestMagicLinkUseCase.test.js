'use strict';

const { RequestMagicLinkUseCase } = require('../../application/auth/RequestMagicLinkUseCase');

const baseConfig = {
  linkTtlMinutes: 15,
  sessionTtlDays: 30,
  mailFrom: 'no-reply@test.co',
  devEchoLink: false,
  buildVerifyUrl: (t) => `https://app.test/auth/verify?token=${t}`,
};

function makeDeps(overrides = {}) {
  const authRepo = {
    findActiveUserByEmail:       jest.fn(),
    findActiveParentByDocument:  jest.fn(),
    invalidatePendingLoginTokens: jest.fn().mockResolvedValue(),
    createLoginToken:            jest.fn().mockResolvedValue(),
  };
  const emailAdapter = { send: jest.fn().mockResolvedValue() };
  const logger = { warn: jest.fn(), error: jest.fn() };
  return {
    authRepo,
    emailAdapter,
    logger,
    config: { ...baseConfig, ...overrides.config },
  };
}

describe('RequestMagicLinkUseCase', () => {
  test('email desconocido → no envía nada, responde { sent: false }', async () => {
    const deps = makeDeps();
    deps.authRepo.findActiveUserByEmail.mockResolvedValue(null);
    const uc = new RequestMagicLinkUseCase(deps);

    const res = await uc.execute({ email: 'ghost@test.co' });

    expect(res).toEqual({ sent: false });
    expect(deps.authRepo.createLoginToken).not.toHaveBeenCalled();
    expect(deps.emailAdapter.send).not.toHaveBeenCalled();
  });

  test('email conocido → invalida pendientes, crea token y envía correo', async () => {
    const deps = makeDeps();
    deps.authRepo.findActiveUserByEmail.mockResolvedValue({
      id: 'u1', email: 'ana@test.co', first_name: 'Ana', role: 'coordinator',
    });
    const uc = new RequestMagicLinkUseCase(deps);

    const res = await uc.execute({ email: 'ana@test.co', ip: '1.2.3.4' });

    expect(res.sent).toBe(true);
    expect(deps.authRepo.invalidatePendingLoginTokens).toHaveBeenCalledWith('u1');
    expect(deps.authRepo.createLoginToken).toHaveBeenCalledWith(expect.objectContaining({
      userId: 'u1', ip: '1.2.3.4',
    }));
    const sent = deps.emailAdapter.send.mock.calls[0][0];
    expect(sent.to).toBe('ana@test.co');
    expect(sent.html).toContain('/auth/verify?token=');
  });

  test('búsqueda por documento para el portal de padres', async () => {
    const deps = makeDeps();
    deps.authRepo.findActiveParentByDocument.mockResolvedValue({
      id: 'p1', email: 'padre@test.co', first_name: 'Luis', role: 'parent',
    });
    const uc = new RequestMagicLinkUseCase(deps);

    await uc.execute({ documentNumber: '43567890' });

    expect(deps.authRepo.findActiveParentByDocument).toHaveBeenCalledWith('43567890');
    expect(deps.emailAdapter.send).toHaveBeenCalled();
  });

  test('devEchoLink=true → devuelve devLink y no lanza aunque falle el correo', async () => {
    const deps = makeDeps({ config: { devEchoLink: true } });
    deps.authRepo.findActiveUserByEmail.mockResolvedValue({ id: 'u1', email: 'a@test.co', first_name: 'A', role: 'teacher' });
    deps.emailAdapter.send.mockRejectedValue(new Error('SMTP caído'));
    const uc = new RequestMagicLinkUseCase(deps);

    const res = await uc.execute({ email: 'a@test.co' });

    expect(res.sent).toBe(true);
    expect(res.devLink).toContain('/auth/verify?token=');
  });

  test('sin email ni documento → { sent: false }', async () => {
    const deps = makeDeps();
    const uc = new RequestMagicLinkUseCase(deps);
    expect(await uc.execute({})).toEqual({ sent: false });
  });
});
