'use strict';

/**
 * Migration 012: Módulos habilitados por colegio.
 *
 * `schools.enabled_modules` (jsonb array de claves) controla qué funcionalidades
 * están disponibles para cada tenant. Por defecto se habilitan TODAS, de modo que
 * los colegios existentes no cambian de comportamiento; el superadmin desactiva
 * lo que sobre en cada colegio.
 *
 * Claves válidas: ver src/domain/schools/modules.js
 */
const { ALL_MODULES } = require('../../../domain/schools/modules');

exports.up = async (knex) => {
  await knex.schema.alterTable('schools', (t) => {
    t.jsonb('enabled_modules').notNullable().defaultTo(JSON.stringify(ALL_MODULES));
  });
  // Backfill explícito por si alguna fila quedara con NULL en motores antiguos.
  await knex('schools')
    .whereNull('enabled_modules')
    .update({ enabled_modules: JSON.stringify(ALL_MODULES) });
};

exports.down = async (knex) => {
  await knex.schema.alterTable('schools', (t) => {
    t.dropColumn('enabled_modules');
  });
};
