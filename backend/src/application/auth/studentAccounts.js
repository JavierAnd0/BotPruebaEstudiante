'use strict';

const {
  generateReadablePassword,
  hashPassword,
  generateStudentUsername,
  encryptSecret,
  decryptSecret,
} = require('../../domain/auth/passwords');

/**
 * Crea la cuenta de acceso (users, rol 'student') de un estudiante que aún no
 * tiene una. La contraseña se guarda además cifrada en `credential_secret` para
 * que el superadministrador pueda volver a consultarla.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} db
 * @param {object} student  fila de students ({ id, school_id, first_name, last_name, document_number, document_type })
 * @returns {Promise<{ userId: string, username: string, password: string }>}
 */
async function provisionStudentAccount(db, student) {
  const username = await generateStudentUsername(
    db,
    student.school_id,
    student.document_number,
    student.document_type,
  );
  const password = generateReadablePassword();

  const [row] = await db('users')
    .insert({
      school_id:         student.school_id,
      email:             null,
      firebase_uid:      null,
      first_name:        student.first_name,
      last_name:         student.last_name,
      role:              'student',
      username,
      password_hash:     await hashPassword(password),
      credential_secret: encryptSecret(password),
      student_id:        student.id,
      is_active:         student.is_active !== false,
    })
    .returning('id');

  return { userId: row.id, username, password };
}

/**
 * Restablece la contraseña de la cuenta de un estudiante (creándola si no existe).
 *
 * @param {import('knex').Knex} db
 * @param {object} student
 * @returns {Promise<{ userId: string, username: string, password: string }>}
 */
async function resetStudentPassword(db, student) {
  const existing = await db('users')
    .where({ student_id: student.id, role: 'student' })
    .first('id', 'username');

  if (!existing) return provisionStudentAccount(db, student);

  const password = generateReadablePassword();

  await db('users')
    .where({ id: existing.id })
    .update({
      password_hash:       await hashPassword(password),
      credential_secret:   encryptSecret(password),
      password_changed_at: db.fn.now(),
      // La cuenta sigue el estado del estudiante: un retirado no se reactiva.
      is_active:           student.is_active !== false,
    });

  return { userId: existing.id, username: existing.username, password };
}

/**
 * Lista de credenciales de acceso de todos los estudiantes activos de un colegio,
 * organizada por grado/grupo del año académico activo. Crea las cuentas que
 * falten. Uso exclusivo del superadministrador.
 *
 * @param {import('knex').Knex} db
 * @param {string} schoolId
 * @returns {Promise<{ groups: Array, missingProvisioned: number }>}
 */
async function listSchoolStudentCredentials(db, schoolId) {
  // En una transacción con lock por colegio: dos llamadas simultáneas no crean
  // cuentas duplicadas (ni chocan generando el mismo username).
  const pending = await db.transaction(async (trx) => {
    await trx.raw('SELECT pg_advisory_xact_lock(hashtext(?))', [`student-accounts:${schoolId}`]);
    const missing = await trx('students as s')
      .where({ 's.school_id': schoolId, 's.is_active': true })
      .whereNotExists(
        trx('users as u').whereRaw('u.student_id = s.id').where('u.role', 'student')
      )
      .select('s.id', 's.school_id', 's.first_name', 's.last_name', 's.document_type', 's.document_number');

    for (const student of missing) {
      // Secuencial: generateStudentUsername lee y luego escribe.
      await provisionStudentAccount(trx, student);
    }
    return missing;
  });

  const rows = await db('students as s')
    .join('users as u', function () {
      this.on('u.student_id', 's.id').andOnVal('u.role', 'student');
    })
    // El filtro de año va en el JOIN: un estudiante sin matrícula en el año
    // activo sale igual (en "Sin grupo asignado") en vez de desaparecer.
    .leftJoin('academic_years as ay', function () {
      this.on('ay.school_id', 's.school_id').andOnVal('ay.is_active', true);
    })
    .leftJoin('student_classroom as sc', function () {
      this.on('sc.student_id', 's.id')
        .andOn('sc.academic_year_id', 'ay.id')
        .andOnVal('sc.enrollment_status', 'active');
    })
    .leftJoin('classrooms as c', 'c.id', 'sc.classroom_id')
    .leftJoin('grade_levels as gl', 'gl.id', 'c.grade_level_id')
    .where('s.school_id', schoolId)
    .where('s.is_active', true)
    .select(
      's.id', 's.first_name', 's.last_name', 's.document_type', 's.document_number',
      'u.username', 'u.credential_secret', 'u.is_active as account_active',
      'c.id as classroom_id', 'c.name as classroom_name',
      'gl.name as grade_level_name', 'gl.sort_order as grade_sort',
    )
    .orderBy(['gl.sort_order', 'c.name', 's.last_name', 's.first_name']);

  const groupMap = new Map();
  for (const r of rows) {
    const key = r.classroom_id || '_none';
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        classroom_id:   r.classroom_id || null,
        classroom_name: r.classroom_name || null,
        grade_level_name: r.grade_level_name || 'Sin grupo asignado',
        grade_sort:     r.grade_sort ?? 9999,
        students:       [],
      });
    }
    groupMap.get(key).students.push({
      id:             r.id,
      name:           `${r.last_name}, ${r.first_name}`,
      document:       `${r.document_type} ${r.document_number}`,
      username:       r.username,
      password:       decryptSecret(r.credential_secret) || null,
      account_active: r.account_active,
    });
  }

  const groups = [...groupMap.values()].sort(
    (a, b) => a.grade_sort - b.grade_sort || String(a.classroom_name).localeCompare(String(b.classroom_name)),
  );

  return { groups, missingProvisioned: pending.length };
}

module.exports = { provisionStudentAccount, resetStudentPassword, listSchoolStudentCredentials };
