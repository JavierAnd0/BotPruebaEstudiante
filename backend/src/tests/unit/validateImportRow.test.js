'use strict';

const { validateImportRow } = require('../../presentation/students/students.schema');

const ctx = (opts = {}) => ({
  schoolDocs: new Set(opts.schoolDocs || []),
  fileDocs: new Map(Object.entries(opts.fileDocs || {})),
});

describe('validateImportRow', () => {
  test('fila completa y única → valid', () => {
    const r = validateImportRow(
      { lastName: 'Gomez Perez', firstName: 'Ana', documentType: 'ti', documentNumber: ' 12345 ', parentPhone: '3001112222' },
      ctx({ fileDocs: { 12345: 1 } }),
    );
    expect(r.status).toBe('valid');
    expect(r.errors).toHaveLength(0);
    expect(r.clean).toMatchObject({ documentType: 'TI', documentNumber: '12345' });
  });

  test('sin apellidos / sin documento → error con campos señalados', () => {
    const r = validateImportRow({ firstName: 'Ana' }, ctx());
    expect(r.status).toBe('error');
    expect(r.errors.map((e) => e.field).sort()).toEqual(['documentNumber', 'lastName']);
  });

  test('tipo de documento inválido → error', () => {
    const r = validateImportRow(
      { lastName: 'G', firstName: 'A', documentType: 'ZZ', documentNumber: '999' },
      ctx({ fileDocs: { 999: 1 } }),
    );
    expect(r.status).toBe('error');
    expect(r.errors[0].field).toBe('documentType');
  });

  test('teléfono con letras → error', () => {
    const r = validateImportRow(
      { lastName: 'G', firstName: 'A', documentNumber: '999', parentPhone: 'abc' },
      ctx({ fileDocs: { 999: 1 } }),
    );
    expect(r.errors.some((e) => e.field === 'parentPhone')).toBe(true);
  });

  test('documento ya existe en el colegio → duplicate (no bloquea)', () => {
    const r = validateImportRow(
      { lastName: 'G', firstName: 'A', documentNumber: '777' },
      ctx({ schoolDocs: ['777'], fileDocs: { 777: 1 } }),
    );
    expect(r.status).toBe('duplicate');
  });

  test('documento repetido dentro del archivo → error', () => {
    const r = validateImportRow(
      { lastName: 'G', firstName: 'A', documentNumber: '555' },
      ctx({ fileDocs: { 555: 2 } }),
    );
    expect(r.status).toBe('error');
    expect(r.errors.some((e) => /repetido/i.test(e.message))).toBe(true);
  });
});
