'use strict';

const data = require('../../infrastructure/database/data/divipola.json');

describe('dataset DIVIPOLA (divipola.json)', () => {
  test('tiene ~1.100 municipios', () => {
    expect(data.length).toBeGreaterThan(1000);
    expect(data.length).toBeLessThan(1300);
  });

  test('32-33 departamentos únicos, incluye Bogotá D.C. y Antioquia', () => {
    const deps = new Map(data.map((r) => [r.departamentoDANE, r.departamento]));
    expect(deps.size).toBeGreaterThanOrEqual(32);
    expect(deps.size).toBeLessThanOrEqual(33);
    expect(deps.get('11')).toMatch(/BOGOT/);
    expect(deps.get('05')).toBe('ANTIOQUIA');
  });

  test('cada registro tiene las 5 claves esperadas', () => {
    for (const r of data) {
      expect(r).toEqual(expect.objectContaining({
        region: expect.any(String),
        departamento: expect.any(String),
        municipio: expect.any(String),
        departamentoDANE: expect.any(String),
        municipioDANE: expect.any(String),
      }));
    }
  });

  test('códigos: depto de 2 díg, municipio de 5 díg y prefijado por el depto', () => {
    for (const r of data) {
      expect(r.departamentoDANE).toMatch(/^\d{2}$/);
      expect(r.municipioDANE).toMatch(/^\d{5}$/);
      expect(r.municipioDANE.startsWith(r.departamentoDANE)).toBe(true);
    }
  });

  test('sin códigos de municipio duplicados', () => {
    const codes = data.map((r) => r.municipioDANE);
    expect(new Set(codes).size).toBe(codes.length);
  });
});
