'use strict';

/**
 * Migration 016: Borradores de importación masiva de estudiantes.
 *
 * El colegio sube un .xlsx → se crea un batch en estado 'draft' con las filas
 * parseadas y validadas en `rows` (jsonb). El admin revisa/corrige la tabla
 * (autosave por fila) y al confirmar se insertan los estudiantes en `students`.
 * Nada entra a `students` hasta la confirmación.
 */

exports.up = async (knex) => {
  await knex.schema.createTable('student_import_batches', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('school_id').references('id').inTable('schools').onDelete('CASCADE').notNullable();
    t.uuid('created_by').references('id').inTable('users').onDelete('SET NULL');
    t.uuid('classroom_id').references('id').inTable('classrooms').onDelete('SET NULL');
    t.uuid('academic_year_id').references('id').inTable('academic_years').onDelete('SET NULL');
    t.string('status', 20).notNullable().defaultTo('draft');   // draft | confirmed | discarded
    t.string('original_filename', 255);
    t.jsonb('rows').notNullable().defaultTo('[]');
    t.timestamp('confirmed_at');
    t.timestamps(true, true);

    t.index(['school_id', 'status']);
  });
};

exports.down = async (knex) => {
  await knex.schema.dropTableIfExists('student_import_batches');
};
