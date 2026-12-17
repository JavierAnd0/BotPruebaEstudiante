'use strict';

const ExcelJS = require('exceljs');
const { parseStudentSheet, normalizeHeader } = require('../../infrastructure/excel/parseStudentSheet');

async function xlsx(rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('E');
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe('normalizeHeader', () => {
  test('minúsculas, sin tildes ni símbolos', () => {
    expect(normalizeHeader('Número Documento')).toBe('numerodocumento');
    expect(normalizeHeader('  Tipo Doc. ')).toBe('tipodoc');
    expect(normalizeHeader('APELLIDOS Y NOMBRES')).toBe('apellidosynombres');
  });
});

describe('parseStudentSheet', () => {
  test('mapea encabezados con tildes/variantes y salta filas vacías', async () => {
    const buf = await xlsx([
      ['Apellidos', 'Nombres', 'Tipo Doc', 'Número Documento', 'Celular acudiente'],
      ['ANDRADE ROJAS', 'JUAN', 'TI', '9990001', '3001112222'],
      ['', '', '', '', ''],
      ['PEREZ GOMEZ', 'LUCIA', '', '9990002', ''],
    ]);
    const rows = await parseStudentSheet(buf);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ rowNumber: 1, lastName: 'ANDRADE ROJAS', firstName: 'JUAN', documentNumber: '9990001', parentPhone: '3001112222' });
    expect(rows[1]).toMatchObject({ rowNumber: 2, documentNumber: '9990002', documentType: '' });
  });

  test('acepta alias "cedula" / "identificacion" para el documento', async () => {
    const buf = await xlsx([
      ['Apellido', 'Nombre', 'Cédula'],
      ['GOMEZ', 'ANA', '123456'],
    ]);
    const rows = await parseStudentSheet(buf);
    expect(rows[0].documentNumber).toBe('123456');
  });

  test('lanza ValidationError si falta una columna obligatoria', async () => {
    const buf = await xlsx([
      ['Apellidos', 'Nombres', 'Celular'],
      ['GOMEZ', 'ANA', '3001112222'],
    ]);
    await expect(parseStudentSheet(buf)).rejects.toMatchObject({
      name: 'ValidationError',
      message: expect.stringMatching(/Documento/),
    });
  });

  test('lanza ValidationError si el archivo no es un xlsx', async () => {
    await expect(parseStudentSheet(Buffer.from('esto no es excel'))).rejects.toMatchObject({ name: 'ValidationError' });
  });
});
