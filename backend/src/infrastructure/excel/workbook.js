'use strict';

/**
 * Helpers compartidos para generar y enviar libros de Excel (ExcelJS).
 * Usados por las exportaciones (`presentation/export`) y la plantilla de
 * importación de estudiantes.
 */

/** Estiliza la fila 1 como encabezado (fondo índigo, texto blanco, negrita). */
function styleHeader(worksheet, colCount) {
  const headerRow = worksheet.getRow(1);
  for (let i = 1; i <= colCount; i++) {
    const cell = headerRow.getCell(i);
    cell.font      = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF666CFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border    = { bottom: { style: 'thin', color: { argb: 'FFE0E0E0' } } };
  }
  headerRow.height = 22;
}

/** Bordes suaves y alineación para el rango de filas de datos. */
function styleRows(worksheet, startRow, endRow, colCount) {
  for (let r = startRow; r <= endRow; r++) {
    const row = worksheet.getRow(r);
    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c);
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
      cell.border = { bottom: { style: 'hair', color: { argb: 'FFE0E0E0' } } };
    }
    row.height = 18;
  }
}

/** Escribe el workbook en la respuesta HTTP como descarga .xlsx. */
function sendWorkbook(res, workbook, filename) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return workbook.xlsx.write(res).then(() => res.end());
}

module.exports = { styleHeader, styleRows, sendWorkbook };
