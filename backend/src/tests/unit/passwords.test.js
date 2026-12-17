'use strict';

const {
  generateReadablePassword,
  hashPassword,
  verifyPassword,
  generateStudentUsername,
  encryptSecret,
  decryptSecret,
} = require('../../domain/auth/passwords');

describe('generateReadablePassword', () => {
  test('longitud por defecto 10 y sin caracteres ambiguos', () => {
    const pw = generateReadablePassword();
    expect(pw).toHaveLength(10);
    expect(pw).toMatch(/^[a-z2-9]+$/);
    expect(pw).not.toMatch(/[01loi]/);
  });

  test('respeta la longitud pedida', () => {
    expect(generateReadablePassword(16)).toHaveLength(16);
  });
});

describe('hashPassword / verifyPassword', () => {
  test('round-trip: la contraseña correcta verifica, otra no', async () => {
    const hash = await hashPassword('Secret-123');
    expect(hash).not.toContain('Secret-123');
    expect(await verifyPassword('Secret-123', hash)).toBe(true);
    expect(await verifyPassword('otra', hash)).toBe(false);
  }, 15000);

  test('hash nulo o vacío → false sin lanzar', async () => {
    expect(await verifyPassword('x', null)).toBe(false);
    expect(await verifyPassword('x', '')).toBe(false);
  }, 15000);
});

describe('encryptSecret / decryptSecret', () => {
  test('round-trip devuelve el valor original', () => {
    const blob = encryptSecret('udraahxrz2');
    expect(blob).not.toContain('udraahxrz2');
    expect(blob.split('.')).toHaveLength(3);
    expect(decryptSecret(blob)).toBe('udraahxrz2');
  });

  test('blob inválido o manipulado → null', () => {
    expect(decryptSecret('no-es-un-blob')).toBeNull();
    const blob = encryptSecret('secreto');
    expect(decryptSecret(blob.slice(0, -4) + 'AAAA')).toBeNull();
  });
});

describe('generateStudentUsername', () => {
  function fakeDb(existing = []) {
    const taken = new Set(existing.map((u) => u.toLowerCase()));
    return () => ({
      where() { return this; },
      whereRaw(_sql, [val]) { this._q = val; return this; },
      first() { return Promise.resolve(taken.has(this._q) ? { id: 'x' } : undefined); },
    });
  }

  test('documento libre → usa el documento tal cual', async () => {
    const username = await generateStudentUsername(fakeDb([]), 's1', '1092345678', 'TI');
    expect(username).toBe('1092345678');
  });

  test('documento tomado → añade sufijo de tipo, luego numérico', async () => {
    const db = fakeDb(['1092345678']);
    const username = await generateStudentUsername(db, 's1', '1092345678', 'TI');
    expect(username).toBe('1092345678-ti');
  });

  test('documento y variante de tipo tomados → sufijo numérico', async () => {
    const db = fakeDb(['1092345678', '1092345678-ti']);
    const username = await generateStudentUsername(db, 's1', '1092345678', 'TI');
    expect(username).toBe('1092345678-2');
  });
});
