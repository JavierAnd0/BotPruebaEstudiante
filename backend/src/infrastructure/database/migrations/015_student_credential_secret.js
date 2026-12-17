'use strict';

/**
 * Migration 015: Guarda la contraseña de acceso del estudiante cifrada en reposo.
 *
 * El superadministrador es el único que gestiona estas credenciales y necesita
 * poder consultarlas más de una vez (para entregárselas al colegio sin tener que
 * restablecerlas). Se guarda un blob AES-256-GCM en `users.credential_secret`;
 * la llave vive solo en el entorno (`AUTH_CREDENTIAL_KEY`).
 */

exports.up = async (knex) => {
  await knex.schema.alterTable('users', (t) => {
    t.text('credential_secret'); // AES-256-GCM: base64(iv).base64(tag).base64(ciphertext)
  });
};

exports.down = async (knex) => {
  await knex.schema.alterTable('users', (t) => {
    t.dropColumn('credential_secret');
  });
};
