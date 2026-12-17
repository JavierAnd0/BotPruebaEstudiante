'use strict';

/**
 * Migration 014: Credenciales de acceso por estudiante (usuario + contraseña).
 *
 * Cada estudiante puede tener una fila en `users` con rol 'student', vinculada
 * por `users.student_id`. El acudiente accede con ese usuario y contraseña
 * (el usuario por defecto es el número de documento del estudiante).
 *
 *  - users.email        pasa a nullable (los estudiantes no tienen correo).
 *  - users.username     identificador de login (único por colegio).
 *  - users.password_hash hash bcrypt de la contraseña.
 *  - users.student_id   enlace a la fila de students que representa la cuenta.
 *
 * El staff (superadmin/school_admin/coordinator/teacher) sigue usando magic link
 * por correo; para ellos username/password_hash quedan NULL.
 */

exports.up = async (knex) => {
  await knex.schema.alterTable('users', (t) => {
    t.string('email', 254).nullable().alter();
    t.string('username', 60);
    t.string('password_hash', 255);
    t.uuid('student_id').references('id').inTable('students').onDelete('CASCADE');
  });

  // username único por colegio, solo para cuentas con usuario (estudiantes)
  await knex.raw(`
    CREATE UNIQUE INDEX users_school_username_uidx
    ON users (school_id, lower(username))
    WHERE username IS NOT NULL
  `);

  // un estudiante no puede tener dos cuentas
  await knex.raw(`
    CREATE UNIQUE INDEX users_student_id_uidx
    ON users (student_id)
    WHERE student_id IS NOT NULL
  `);
};

exports.down = async (knex) => {
  await knex.raw('DROP INDEX IF EXISTS users_school_username_uidx');
  await knex.raw('DROP INDEX IF EXISTS users_student_id_uidx');
  await knex.schema.alterTable('users', (t) => {
    t.dropColumn('student_id');
    t.dropColumn('password_hash');
    t.dropColumn('username');
    // email se deja nullable: podría haber filas de estudiante con NULL.
  });
};
