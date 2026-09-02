'use strict';

// Evita que el require de AuthKnexRepository intente abrir una conexión real.
jest.mock('../../infrastructure/database/knex/config', () => {
  const qb = new Proxy(function () {}, { get: () => () => qb });
  return qb;
});

const { makeAuthenticate } = require('../../presentation/middlewares/authenticate.middleware');

function makeRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json   = jest.fn().mockReturnValue(res);
  return res;
}

function makeReq(authHeader) {
  return { headers: authHeader === undefined ? {} : { authorization: authHeader } };
}

describe('authenticate middleware', () => {
  let repo, authenticate;

  beforeEach(() => {
    repo = {
      findValidSession: jest.fn(),
      touchSession:     jest.fn().mockResolvedValue(),
    };
    authenticate = makeAuthenticate(repo);
  });

  test('sin header Authorization → 401', async () => {
    const res = makeRes();
    await authenticate(makeReq(), res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
    expect(repo.findValidSession).not.toHaveBeenCalled();
  });

  test('header sin "Bearer " → 401', async () => {
    const res = makeRes();
    await authenticate(makeReq('Basic abc'), res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
  });

  test('Bearer vacío → 401', async () => {
    const res = makeRes();
    await authenticate(makeReq('Bearer   '), res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
  });

  test('sesión inexistente/expirada → 401', async () => {
    repo.findValidSession.mockResolvedValue(null);
    const res = makeRes();
    await authenticate(makeReq('Bearer token-x'), res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
  });

  test('sesión válida → inyecta req.user y llama next()', async () => {
    repo.findValidSession.mockResolvedValue({
      session_id: 's1',
      user_id:    'u1',
      email:      'ana@colegio.co',
      role:       'coordinator',
      school_id:  'school-1',
      first_name: 'Ana',
      last_name:  'Ruiz',
    });
    const req = makeReq('Bearer good-token');
    const next = jest.fn();
    await authenticate(req, makeRes(), next);

    expect(next).toHaveBeenCalledWith();
    expect(req.user).toMatchObject({
      id: 'u1', dbId: 'u1', uid: 'u1',
      email: 'ana@colegio.co', role: 'coordinator', schoolId: 'school-1',
    });
    expect(req.sessionToken).toBe('good-token');
  });

  test('sesión válida → actualiza last_used_at', async () => {
    repo.findValidSession.mockResolvedValue({ session_id: 's9', user_id: 'u9', role: 'teacher' });
    await authenticate(makeReq('Bearer t'), makeRes(), jest.fn());
    expect(repo.touchSession).toHaveBeenCalledWith('s9');
  });

  test('error del repositorio → next(err)', async () => {
    const boom = new Error('db down');
    repo.findValidSession.mockRejectedValue(boom);
    const next = jest.fn();
    await authenticate(makeReq('Bearer t'), makeRes(), next);
    expect(next).toHaveBeenCalledWith(boom);
  });
});
