'use strict';

const ExcelJS = require('exceljs');
const { ValidationError } = require('../../presentation/middlewares/errorHandler.middleware');

/** Normaliza un encabezado: minúsculas, sin tildes, sin espacios/puntuación. */
function normalizeHeader(h) {
  return String(h ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')   // quita tildes
    .replace(/[^a-z0-9]/g, '');
}

// Encabezado normalizado → campo canónico. Se aceptan varios alias por columna.
const HEADER_ALIASES = {
  lastName: ['apellidos', 'apellido', 'apellidosestudiante', 'apellidosynombres'],
  firstName: ['nombres', 'nombre', 'nombresestudiante'],
  documentType: ['tipodoc', 'tipodocumento', 'tipo', 'tipodeidentificacion', 'tipoid'],
  documentNumber: ['documento', 'numerodocumento', 'nrodocumento', 'ndocumento', 'documentos', 'identificacion', 'cedula', 'tarjetaidentidad', 'numeroidentificacion', 'id'],
  parentPhone: ['celular', 'telefono', 'telefonoacudiente', 'celularacudiente', 'celularpadre', 'contacto', 'numerocelular'],
  parentName: ['acudiente', 'nombreacudiente', 'nombredelacudiente', 'padre', 'madre', 'responsable'],
};

const REQUIRED_FIELDS = ['lastName', 'firstName', 'documentNumber'];
const FIELD_LABEL = {
  lastName: 'Apellidos',
  firstName: 'Nombres',
  documentType: 'Tipo Doc',
  documentNumber: 'Documento',
  parentPhone: 'Celular',
  parentName: 'Nombre acudiente',
};

/** Valor de celda de ExcelJS → string plano. */
function cellText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    if (value.text) return String(value.text).trim();           // rich text / hyperlink
    if (value.result !== undefined) return String(value.result).trim(); // fórmula
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    return '';
  }
  return String(value).trim();
}

/**
 * Parsea la primera hoja de un .xlsx de estudiantes.
 *
 * @param {Buffer} buffer
 * @returns {Promise<Array<{ rowNumber, lastName, firstName, documentType, documentNumber, parentName, parentPhone }>>}
 * @throws {ValidationError} si el archivo no se puede leer o faltan columnas obligatorias.
 */
async function parseStudentSheet(buffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    throw new ValidationError('No se pudo leer el archivo. Debe ser un Excel (.xlsx) válido.');
  }

  const ws = wb.worksheets[0];
  if (!ws || ws.rowCount < 1) {
    throw new ValidationError('El archivo está vacío.');
  }

  // ── Mapa columna(1-index) → campo canónico, a partir de la fila 1 ──
  const headerValues = ws.getRow(1).values || [];
  const colToField = {};
  const seen = new Set();
  for (let c = 1; c < headerValues.length; c++) {
    const norm = normalizeHeader(headerValues[c]);
    if (!norm) continue;
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(norm) && !seen.has(field)) {
        colToField[c] = field;
        seen.add(field);
        break;
      }
    }
  }

  const missing = REQUIRED_FIELDS.filter((f) => !seen.has(f));
  if (missing.length) {
    const found = [...seen].map((f) => FIELD_LABEL[f]).join(', ') || 'ninguna reconocida';
    throw new ValidationError(
      `Faltan columnas obligatorias: ${missing.map((f) => FIELD_LABEL[f]).join(', ')}. ` +
      `Columnas reconocidas en el archivo: ${found}. Descarga la plantilla y úsala como base.`,
    );
  }

  // ── Filas de datos ──
  const out = [];
  let n = 0;
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const rec = { lastName: '', firstName: '', documentType: '', documentNumber: '', parentName: '', parentPhone: '' };
    for (const [col, field] of Object.entries(colToField)) {
      rec[field] = cellText(row.getCell(Number(col)).value);
    }
    // Fila totalmente vacía → se ignora
    if (!Object.values(rec).some((v) => v !== '')) return;
    n += 1;
    out.push({ rowNumber: n, ...rec });
  });

  return out;
}

module.exports = { parseStudentSheet, normalizeHeader, HEADER_ALIASES, FIELD_LABEL, REQUIRED_FIELDS };
