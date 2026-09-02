'use strict';

const {
  generateRawToken,
  hashToken,
  safeEqualHex,
  expiryFromMinutes,
  expiryFromDays,
} = require('../../domain/auth/tokens');

describe('domain/auth/tokens', () => {
  test('generateRawToken produce tokens urlsafe únicos y largos', () => {
    const a = generateRawToken();
    const b = generateRawToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(a.length).toBeGreaterThanOrEqual(40);
  });

  test('hashToken es determinista y de 64 hex', () => {
    expect(hashToken('abc')).toBe(hashToken('abc'));
    expect(hashToken('abc')).toMatch(/^[a-f0-9]{64}$/);
    expect(hashToken('abc')).not.toBe(hashToken('abd'));
  });

  test('safeEqualHex compara hashes correctamente', () => {
    const h = hashToken('x');
    expect(safeEqualHex(h, h)).toBe(true);
    expect(safeEqualHex(h, hashToken('y'))).toBe(false);
    expect(safeEqualHex(h, 'zz')).toBe(false);
  });

  test('expiryFromMinutes / expiryFromDays devuelven fechas futuras', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    expect(expiryFromMinutes(15, now).toISOString()).toBe('2026-01-01T00:15:00.000Z');
    expect(expiryFromDays(30, now).toISOString()).toBe('2026-01-31T00:00:00.000Z');
  });
});
