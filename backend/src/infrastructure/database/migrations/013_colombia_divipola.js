'use strict';

/**
 * Migration 013: Catálogo DIVIPOLA (División Político-Administrativa DANE).
 *
 * Datos oficiales de departamentos y municipios de Colombia con sus códigos DANE.
 * Se cargan desde el JSON versionado en el repo (dato canónico e inmutable):
 *   src/infrastructure/database/data/divipola.json
 *
 * También agrega a `schools` los códigos DANE de ubicación (opcionales); las
 * columnas de texto `city` / `department` se conservan para compatibilidad.
 */
const path = require('path');
const { toTitleCase } = require('../../../domain/shared/text');

exports.up = async (knex) => {
  // ─── Tablas de catálogo ────────────────────────────────────────────────────
  await knex.schema.createTable('divipola_departments', (t) => {
    t.string('code', 2).primary();          // código DANE de 2 dígitos
    t.string('name', 120).notNullable();
    t.index(['name']);
  });

  await knex.schema.createTable('divipola_municipalities', (t) => {
    t.string('code', 5).primary();           // código DANE de 5 dígitos
    t.string('department_code', 2).notNullable()
      .references('code').inTable('divipola_departments').onDelete('CASCADE');
    t.string('name', 160).notNullable();
    t.index(['department_code', 'name']);
  });

  // ─── Carga de datos ────────────────────────────────────────────────────────
  const rows = require(path.join(__dirname, '..', 'data', 'divipola.json'));

  const deptMap = new Map();
  const municipalities = [];
  for (const r of rows) {
    if (!deptMap.has(r.departamentoDANE)) {
      deptMap.set(r.departamentoDANE, {
        code: r.departamentoDANE,
        name: toTitleCase(r.departamento),
      });
    }
    municipalities.push({
      code:            r.municipioDANE,
      department_code: r.departamentoDANE,
      name:            toTitleCase(r.municipio),
    });
  }

  await knex.batchInsert('divipola_departments', [...deptMap.values()], 100);
  await knex.batchInsert('divipola_municipalities', municipalities, 200);

  // ─── Columnas de ubicación en schools ─────────────────────────────────────
  await knex.schema.alterTable('schools', (t) => {
    t.string('department_code', 2);
    t.string('municipality_code', 5);
  });
};

exports.down = async (knex) => {
  await knex.schema.alterTable('schools', (t) => {
    t.dropColumn('department_code');
    t.dropColumn('municipality_code');
  });
  await knex.schema.dropTableIfExists('divipola_municipalities');
  await knex.schema.dropTableIfExists('divipola_departments');
};
