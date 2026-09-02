'use strict';

/**
 * Migration 011: Autenticación passwordless (magic link) + sesiones propias.
 *
 * Reemplaza a Firebase Authentication:
 *  - login_tokens : enlaces de acceso de un solo uso, con expiración corta.
 *  - sessions     : sesiones de servidor (token opaco, hash en DB, revocables).
 *  - users.firebase_uid pasa a nullable (queda solo como referencia histórica;
 *    ya no se usa para autenticar). El identificador de login es users.email.
 */

exports.up = async (knex) => {
  // ─── users.firebase_uid → nullable ─────────────────────────────────────────
  await knex.schema.alterTable('users', (t) => {
    t.string('firebase_uid', 128).nullable().alter();
    t.timestamp('password_changed_at'); // reservado para futuro login con contraseña
  });

  // ─── login_tokens ──────────────────────────────────────────────────────────
  await knex.schema.createTable('login_tokens', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.string('token_hash', 64).notNullable().unique();  // sha256 hex del token crudo
    t.timestamp('expires_at').notNullable();
    t.timestamp('consumed_at');
    t.string('requested_ip', 45);
    t.string('requested_user_agent', 255);
    t.timestamp('created_at').defaultTo(knex.fn.now());

    t.index(['user_id']);
    t.index(['expires_at']);
  });

  // ─── sessions ──────────────────────────────────────────────────────────────
  await knex.schema.createTable('sessions', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.string('token_hash', 64).notNullable().unique();  // sha256 hex del token de sesión
    t.string('ip', 45);
    t.string('user_agent', 255);
    t.timestamp('expires_at').notNullable();
    t.timestamp('last_used_at').defaultTo(knex.fn.now());
    t.timestamp('revoked_at');
    t.timestamp('created_at').defaultTo(knex.fn.now());

    t.index(['user_id']);
    t.index(['token_hash']);
  });
};

exports.down = async (knex) => {
  await knex.schema.dropTableIfExists('sessions');
  await knex.schema.dropTableIfExists('login_tokens');
  await knex.schema.alterTable('users', (t) => {
    t.dropColumn('password_changed_at');
    // No se revierte firebase_uid a NOT NULL: podría haber filas con NULL.
  });
};
