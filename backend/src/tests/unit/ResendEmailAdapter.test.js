'use strict';

const { ResendEmailAdapter } = require('../../infrastructure/email/ResendEmailAdapter');
const { createEmailAdapter, isEmailConfigured, ConsoleEmailAdapter } = require('../../infrastructure/email/emailAdapter');

function mockFetch(status, payload) {
  return jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
    text: async () => JSON.stringify(payload),
  });
}

describe('ResendEmailAdapter', () => {
  test('envía con Authorization Bearer y el cuerpo esperado', async () => {
    const fetchImpl = mockFetch(200, { id: 'email_123' });
    const adapter = new ResendEmailAdapter({ apiKey: 're_test', fetchImpl });

    const out = await adapter.send({
      from: 'a@x.co', to: 'b@y.co', subject: 'Hola', html: '<p>Hola</p>', text: 'Hola',
    });

    expect(out).toEqual({ id: 'email_123' });
    const [url, opts] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(opts.headers.Authorization).toBe('Bearer re_test');
    const body = JSON.parse(opts.body);
    expect(body).toMatchObject({ from: 'a@x.co', to: ['b@y.co'], subject: 'Hola', html: '<p>Hola</p>' });
  });

  test('propaga el error cuando Resend responde != 2xx', async () => {
    const adapter = new ResendEmailAdapter({ apiKey: 're_test', fetchImpl: mockFetch(422, { message: 'domain not verified' }) });
    await expect(adapter.send({ from: 'a@x.co', to: 'b@y.co', subject: 's' }))
      .rejects.toThrow(/Resend respondió 422/);
  });

  test('sin API key → lanza', async () => {
    const adapter = new ResendEmailAdapter({ apiKey: undefined, fetchImpl: mockFetch(200, {}) });
    await expect(adapter.send({ from: 'a', to: 'b', subject: 's' })).rejects.toThrow(/RESEND_API_KEY/);
  });
});

describe('createEmailAdapter / isEmailConfigured', () => {
  const OLD = process.env;
  beforeEach(() => { process.env = { ...OLD }; });
  afterAll(() => { process.env = OLD; });

  test('RESEND_API_KEY → adaptador resend', () => {
    process.env.RESEND_API_KEY = 're_x';
    delete process.env.SMTP_USER;
    expect(createEmailAdapter().provider).toBe('resend');
    expect(isEmailConfigured()).toBe(true);
  });

  test('SMTP placeholder → no cuenta como configurado → ConsoleEmailAdapter', () => {
    delete process.env.RESEND_API_KEY;
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_USER = 'u';
    process.env.SMTP_PASS = 'p';
    expect(isEmailConfigured()).toBe(false);
    expect(createEmailAdapter()).toBeInstanceOf(ConsoleEmailAdapter);
  });

  test('SMTP real → adaptador smtp', () => {
    delete process.env.RESEND_API_KEY;
    process.env.SMTP_HOST = 'smtp.brevo.com';
    process.env.SMTP_USER = 'u';
    process.env.SMTP_PASS = 'p';
    expect(isEmailConfigured()).toBe(true);
    expect(createEmailAdapter().provider).toBe('smtp');
  });
});
