'use strict';

const { ALL_MODULES, MODULE_LABELS, isValidModule, sanitizeModules } = require('../../domain/schools/modules');

describe('domain/schools/modules', () => {
  test('ALL_MODULES son las claves de MODULE_LABELS', () => {
    expect(ALL_MODULES).toEqual(Object.keys(MODULE_LABELS));
    expect(ALL_MODULES).toEqual(expect.arrayContaining(['attendance', 'grades', 'portal']));
  });

  test('isValidModule', () => {
    expect(isValidModule('grades')).toBe(true);
    expect(isValidModule('nope')).toBe(false);
    expect(isValidModule(undefined)).toBe(false);
  });

  test('sanitizeModules filtra inválidos, deduplica y ordena según ALL_MODULES', () => {
    expect(sanitizeModules(['grades', 'grades', 'hack', 'attendance']))
      .toEqual(['attendance', 'grades']);
  });

  test('sanitizeModules con entrada no-array → []', () => {
    expect(sanitizeModules(null)).toEqual([]);
    expect(sanitizeModules('grades')).toEqual([]);
  });

  test('sanitizeModules([]) → []', () => {
    expect(sanitizeModules([])).toEqual([]);
  });
});
