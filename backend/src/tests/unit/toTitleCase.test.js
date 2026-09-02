'use strict';

const { toTitleCase } = require('../../domain/shared/text');

describe('toTitleCase', () => {
  test('palabra simple', () => {
    expect(toTitleCase('MEDELLÍN')).toBe('Medellín');
    expect(toTitleCase('ANTIOQUIA')).toBe('Antioquia');
  });

  test('conectores en minúscula salvo al inicio', () => {
    expect(toTitleCase('SAN ANDRÉS DE TUMACO')).toBe('San Andrés de Tumaco');
    expect(toTitleCase('EL CARMEN DE VIBORAL')).toBe('El Carmen de Viboral');
    expect(toTitleCase('LOS PATIOS')).toBe('Los Patios');
  });

  test('siglas con puntos quedan en mayúscula', () => {
    expect(toTitleCase('BOGOTÁ D.C.')).toBe('Bogotá D.C.');
  });

  test('nombres con guion', () => {
    expect(toTitleCase('GÜICÁN DE LA SIERRA')).toBe('Güicán de la Sierra');
  });

  test('vacío / null', () => {
    expect(toTitleCase('')).toBe('');
    expect(toTitleCase(null)).toBe('');
  });
});
