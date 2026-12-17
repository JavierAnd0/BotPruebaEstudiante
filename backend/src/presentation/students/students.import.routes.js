'use strict';

/**
 * Importación masiva de estudiantes desde Excel (.xlsx) con borrador editable.
 *
 * Flujo:  POST /parse  →  batch 'draft' con filas validadas
 *         PUT  /:id/rows/:n  (autosave por fila)
 *         POST /:id/confirm  →  inserta en `students`
 *
 * Montado en app.js ANTES del router de /students para que `/import/...` no
 * choque con `GET /students/:id`.
 */

const router  = require('express').Router();
const ExcelJS = require('exceljs');
const { auth }  = require('../middlewares/authMiddlewares');
const { roles } = require('../middlewares/roles.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { z } = require('zod');
const db = require('../../infrastructure/database/knex/config');
const { parseStudentSheet } = require('../../infrastructure/excel/parseStudentSheet');
const { styleHeader, styleRows, sendWorkbook } = require('../../infrastructure/excel/workbook');
const { validateImportRow, DOC_TYPES } = require('./students.schema');

const importAuth = [...auth, roles('school_admin', 'coordinator')];
const MAX_ROWS = 500;

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Recalcula status/errors de todas las filas del batch contra la BD y el propio archivo. */
async function revalidateRows(rows, schoolId) {
  const nums = rows.map((r) => String(r.documentNumber || '').trim()).filter(Boolean);
  const fileDocs = new Map();
  for (const n of nums) fileDocs.set(n, (fileDocs.get(n) || 0) + 1);

  let schoolDocs = new Set();
  if (nums.length) {
    const existing = await db('students')
      .where({ school_id: schoolId })
      .whereIn('document_number', [...new Set(nums)])
      .pluck('document_number');
    schoolDocs = new Set(existing.map(String));
  }

  return rows.map((r) => {
    if (r.status === 'imported') return r;
    const { clean, status, errors } = validateImportRow(r, { schoolDocs, fileDocs });
    return { ...r, ...clean, status, errors };
  });
}

function summarize(rows) {
  const s = { total: rows.length, valid: 0, duplicate: 0, error: 0, imported: 0 };
  for (const r of rows) s[r.status] = (s[r.status] || 0) + 1;
  return s;
}

const toClient = (b) => ({
  id: b.id,
  status: b.status,
  original_filename: b.original_filename,
  classroom_id: b.classroom_id,
  academic_year_id: b.academic_year_id,
  rows: b.rows,
  summary: summarize(b.rows),
  updated_at: b.updated_at,
  confirmed_at: b.confirmed_at,
});

async function loadBatch(req, res, trx = null) {
  const q = (trx || db)('student_import_batches')
    .where({ id: req.params.batchId, school_id: req.schoolId });
  // Dentro de una transacción se bloquea la fila: las ediciones del borrador son
  // leer-modificar-escribir sobre `rows` y no deben pisarse entre sí.
  const batch = await (trx ? q.forUpdate() : q).first();
  if (!batch) { res.status(404).json({ error: 'Importación no encontrada.' }); return null; }
  return batch;
}

// ─── GET /api/v1/students/import/template ────────────────────────────────────

router.get('/template', ...importAuth, async (_req, res, next) => {
  try {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Estudiantes');
    ws.columns = [
      { header: 'Apellidos',        key: 'lastName',       width: 26 },
      { header: 'Nombres',          key: 'firstName',      width: 24 },
      { header: 'Tipo Doc',         key: 'documentType',   width: 12 },
      { header: 'Documento',        key: 'documentNumber', width: 18 },
      { header: 'Celular acudiente', key: 'parentPhone',   width: 18 },
    ];
    ws.addRow({ lastName: 'ANDRADE RODRIGUEZ', firstName: 'JOHN ALEXANDER', documentType: 'TI', documentNumber: '1081159385', parentPhone: '3042419010' });
    ws.addRow({ lastName: 'ARTEAGA SANCHEZ',   firstName: 'GENESIS ISAAC',  documentType: 'TI', documentNumber: '7244227',    parentPhone: '3225586797' });
    styleHeader(ws, 5);
    styleRows(ws, 2, 3, 5);

    const info = wb.addWorksheet('Instrucciones');
    info.getColumn(1).width = 90;
    [
      'Cómo llenar la plantilla',
      '',
      '• Apellidos y Nombres: obligatorios, en columnas separadas.',
      '• Documento: obligatorio, solo dígitos.',
      `• Tipo Doc: opcional. Si se deja vacío se asume TI. Válidos: ${DOC_TYPES.join(', ')}.`,
      '• Celular acudiente: opcional, 7 a 20 dígitos.',
      '',
      'No cambies los nombres de las columnas de la primera fila.',
      `Máximo ${MAX_ROWS} estudiantes por archivo.`,
      'Después de subir podrás revisar y corregir la tabla antes de confirmar.',
    ].forEach((line) => info.addRow([line]));
    info.getRow(1).font = { bold: true, size: 13 };

    await sendWorkbook(res, wb, 'plantilla_estudiantes.xlsx');
  } catch (err) { next(err); }
});

// ─── GET /api/v1/students/import ────────────────────────────────────────────
// Borradores pendientes del colegio.

router.get('/', ...importAuth, async (req, res, next) => {
  try {
    const drafts = await db('student_import_batches')
      .where({ school_id: req.schoolId, status: 'draft' })
      .orderBy('updated_at', 'desc')
      .limit(10);
    res.json({ data: drafts.map(toClient) });
  } catch (err) { next(err); }
});

// ─── POST /api/v1/students/import/parse ─────────────────────────────────────

const ParseSchema = z.object({
  fileBase64:     z.string().min(1),
  filename:       z.string().max(255).optional(),
  classroomId:    z.string().uuid().nullable().optional(),
  academicYearId: z.string().uuid().nullable().optional(),
});

router.post('/parse', ...importAuth, validate(ParseSchema), async (req, res, next) => {
  try {
    const { fileBase64, filename, classroomId, academicYearId } = req.body;

    const b64 = fileBase64.includes(',') ? fileBase64.split(',').pop() : fileBase64;
    const buffer = Buffer.from(b64, 'base64');
    if (!buffer.length) return res.status(400).json({ error: 'Archivo vacío.' });

    let parsed = await parseStudentSheet(buffer); // lanza ValidationError → 422
    if (parsed.length === 0) {
      return res.status(422).json({ error: 'El archivo no tiene filas de estudiantes.' });
    }
    if (parsed.length > MAX_ROWS) {
      return res.status(422).json({ error: `El archivo tiene ${parsed.length} filas; el máximo es ${MAX_ROWS}. Divídelo en varios archivos.` });
    }

    // Validar clasroom/año si vienen
    if (classroomId) {
      const cls = await db('classrooms').where({ id: classroomId, school_id: req.schoolId }).first('id');
      if (!cls) return res.status(422).json({ error: 'Grupo no encontrado.' });
    }
    if (academicYearId) {
      const year = await db('academic_years').where({ id: academicYearId, school_id: req.schoolId }).first('id');
      if (!year) return res.status(422).json({ error: 'Año académico no encontrado.' });
    }

    const rows = await revalidateRows(
      parsed.map((r) => ({ ...r, status: 'valid', errors: [], studentId: null })),
      req.schoolId,
    );

    const [batch] = await db('student_import_batches')
      .insert({
        school_id:        req.schoolId,
        created_by:       req.user.dbId,
        classroom_id:     classroomId || null,
        academic_year_id: academicYearId || null,
        original_filename: filename || 'estudiantes.xlsx',
        status:           'draft',
        rows:             JSON.stringify(rows),
      })
      .returning('*');

    res.status(201).json({ data: toClient(batch) });
  } catch (err) { next(err); }
});

// ─── GET /api/v1/students/import/:batchId ───────────────────────────────────

router.get('/:batchId', ...importAuth, async (req, res, next) => {
  try {
    const batch = await loadBatch(req, res);
    if (batch) res.json({ data: toClient(batch) });
  } catch (err) { next(err); }
});

// ─── PUT /api/v1/students/import/:batchId/rows/:rowNumber ───────────────────

const RowSchema = z.object({
  lastName:       z.string().max(200).optional(),
  firstName:      z.string().max(200).optional(),
  documentType:   z.string().max(10).optional(),
  documentNumber: z.string().max(40).optional(),
  parentName:     z.string().max(200).nullable().optional(),
  parentPhone:    z.string().max(40).nullable().optional(),
});

router.put('/:batchId/rows/:rowNumber', ...importAuth, validate(RowSchema), async (req, res, next) => {
  try {
    await db.transaction(async (trx) => {
    const batch = await loadBatch(req, res, trx);
    if (!batch) return;
    if (batch.status !== 'draft') return res.status(409).json({ error: 'Esta importación ya fue confirmada.' });

    const rn = Number(req.params.rowNumber);
    const idx = batch.rows.findIndex((r) => r.rowNumber === rn);
    if (idx === -1) return res.status(404).json({ error: 'Fila no encontrada.' });
    if (batch.rows[idx].status === 'imported') return res.status(409).json({ error: 'Esta fila ya fue importada.' });

    batch.rows[idx] = { ...batch.rows[idx], ...req.body };
    const rows = await revalidateRows(batch.rows, req.schoolId);

    await trx('student_import_batches')
      .where({ id: batch.id })
      .update({ rows: JSON.stringify(rows), updated_at: trx.fn.now() });

    res.json({ data: { row: rows[idx], summary: summarize(rows) } });
    });
  } catch (err) { next(err); }
});

// ─── POST /api/v1/students/import/:batchId/rows  (fila nueva vacía) ─────────

router.post('/:batchId/rows', ...importAuth, async (req, res, next) => {
  try {
    await db.transaction(async (trx) => {
    const batch = await loadBatch(req, res, trx);
    if (!batch) return;
    if (batch.status !== 'draft') return res.status(409).json({ error: 'Esta importación ya fue confirmada.' });
    if (batch.rows.length >= MAX_ROWS) return res.status(422).json({ error: `Máximo ${MAX_ROWS} filas.` });

    const nextNum = batch.rows.reduce((m, r) => Math.max(m, r.rowNumber), 0) + 1;
    const newRow = {
      rowNumber: nextNum, lastName: '', firstName: '', documentType: 'TI',
      documentNumber: '', parentName: null, parentPhone: null,
      status: 'error', errors: [{ field: 'lastName', message: 'Apellidos requeridos.' }], studentId: null,
    };
    const rows = [...batch.rows, newRow];

    await trx('student_import_batches')
      .where({ id: batch.id })
      .update({ rows: JSON.stringify(rows), updated_at: trx.fn.now() });

    res.status(201).json({ data: { row: newRow, summary: summarize(rows) } });
    });
  } catch (err) { next(err); }
});

// ─── DELETE /api/v1/students/import/:batchId/rows/:rowNumber ────────────────

router.delete('/:batchId/rows/:rowNumber', ...importAuth, async (req, res, next) => {
  try {
    await db.transaction(async (trx) => {
    const batch = await loadBatch(req, res, trx);
    if (!batch) return;
    if (batch.status !== 'draft') return res.status(409).json({ error: 'Esta importación ya fue confirmada.' });

    const rn = Number(req.params.rowNumber);
    const rows = await revalidateRows(batch.rows.filter((r) => r.rowNumber !== rn), req.schoolId);

    await trx('student_import_batches')
      .where({ id: batch.id })
      .update({ rows: JSON.stringify(rows), updated_at: trx.fn.now() });

    res.json({ data: { summary: summarize(rows) } });
    });
  } catch (err) { next(err); }
});

// ─── POST /api/v1/students/import/:batchId/confirm ─────────────────────────

router.post('/:batchId/confirm', ...importAuth, async (req, res, next) => {
  try {
    // Todo en una transacción con la fila del borrador bloqueada: espera a que
    // terminen los autosaves en curso y evita dos confirmaciones simultáneas.
    const result = await db.transaction(async (trx) => {
      const batch = await loadBatch(req, res, trx);
      if (!batch) return null;
      if (batch.status !== 'draft') {
        res.status(409).json({ error: 'Esta importación ya fue confirmada.' });
        return null;
      }

      const rows = await revalidateRows(batch.rows, req.schoolId);
      const toInsert = rows.filter((r) => r.status === 'valid');

      let activeYearId = batch.academic_year_id;
      if (batch.classroom_id && !activeYearId) {
        const y = await trx('academic_years').where({ school_id: req.schoolId, is_active: true }).first('id');
        activeYearId = y?.id || null;
      }

      let created = 0;
      for (const r of toInsert) {
        const [ins] = await trx('students')
          .insert({
            school_id:       req.schoolId,
            last_name:       r.lastName,
            first_name:      r.firstName,
            document_type:   r.documentType || 'TI',
            document_number: r.documentNumber,
            parent_name:     r.parentName || null,
            parent_phone:    r.parentPhone || null,
          })
          .onConflict(['school_id', 'document_type', 'document_number'])
          .ignore()
          .returning('id');

        if (ins) {
          created += 1;
          r.status = 'imported';
          r.studentId = ins.id;
          r.errors = [];
          if (batch.classroom_id && activeYearId) {
            await trx('student_classroom')
              .insert({
                student_id: ins.id, classroom_id: batch.classroom_id,
                academic_year_id: activeYearId, enrollment_status: 'active',
              })
              .onConflict(['student_id', 'classroom_id', 'academic_year_id'])
              .merge({ enrollment_status: 'active' });
          }
        } else {
          r.status = 'duplicate';
        }
      }

      const anyPending = rows.some((r) => r.status === 'error' || r.status === 'valid');
      await trx('student_import_batches').where({ id: batch.id }).update({
        rows: JSON.stringify(rows),
        status: anyPending ? 'draft' : 'confirmed',
        confirmed_at: anyPending ? null : trx.fn.now(),
        updated_at: trx.fn.now(),
      });

      return { created, rows, enrolled: !!(batch.classroom_id && activeYearId) };
    });
    if (!result) return;

    const summary = summarize(result.rows);
    res.json({
      data: {
        created:          result.created,
        skippedDuplicate: summary.duplicate,
        skippedError:     summary.error,
        enrolled:         result.enrolled,
      },
    });
  } catch (err) { next(err); }
});

// ─── DELETE /api/v1/students/import/:batchId  (descartar) ───────────────────

router.delete('/:batchId', ...importAuth, async (req, res, next) => {
  try {
    const batch = await loadBatch(req, res);
    if (!batch) return;
    await db('student_import_batches').where({ id: batch.id }).update({ status: 'discarded', updated_at: db.fn.now() });
    res.status(204).end();
  } catch (err) { next(err); }
});

module.exports = router;
