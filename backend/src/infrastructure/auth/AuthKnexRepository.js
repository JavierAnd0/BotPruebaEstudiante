'use strict';

const db = require('../database/knex/config');
const { hashToken } = require('../../domain/auth/tokens');

/**
 * Acceso a datos para el flujo de autenticación passwordless.
 * Encapsula las tablas users / login_tokens / sessions.
 */
class AuthKnexRepository {
  constructor(knex = db) {
    this.db = knex;
  }

  // ─── Usuarios ──────────────────────────────────────────────────────────────

  /** Usuario activo por email (case-insensitive). */
  async findActiveUserByEmail(email) {
    return this.db('users')
      .whereRaw('lower(email) = ?', [String(email).trim().toLowerCase()])
      .where({ is_active: true })
      .first();
  }

  /** Usuario activo cuyo acudiente tiene ese número de documento (portal de padres). */
  async findActiveParentByDocument(documentNumber) {
    const doc = String(documentNumber).trim();
    return this.db('users as u')
      .join('student_parents as sp', 'sp.parent_id', 'u.id')
      .join('students as s', 's.id', 'sp.student_id')
      .where('u.role', 'parent')
      .where('u.is_active', true)
      .where('s.parent_document_number', doc)
      .whereNotNull('u.email')
      .select('u.*')
      .first();
  }

  // ─── Login tokens (magic link) ─────────────────────────────────────────────

  async createLoginToken({ userId, rawToken, expiresAt, ip, userAgent }) {
    await this.db('login_tokens').insert({
      user_id:              userId,
      token_hash:           hashToken(rawToken),
      expires_at:           expiresAt,
      requested_ip:         ip || null,
      requested_user_agent: (userAgent || '').slice(0, 255) || null,
    });
  }

  /** Invalida enlaces previos sin consumir de un usuario (uno activo a la vez). */
  async invalidatePendingLoginTokens(userId) {
    await this.db('login_tokens')
      .where({ user_id: userId })
      .whereNull('consumed_at')
      .update({ consumed_at: this.db.fn.now() });
  }

  /**
   * Consume atómicamente un login token válido y devuelve el usuario asociado.
   * Devuelve null si el token no existe, ya fue usado o expiró.
   */
  async consumeLoginToken(rawToken) {
    return this.db.transaction(async (trx) => {
      const row = await trx('login_tokens')
        .where({ token_hash: hashToken(rawToken) })
        .forUpdate()
        .first();

      if (!row) return null;
      if (row.consumed_at) return null;
      if (new Date(row.expires_at) < new Date()) return null;

      await trx('login_tokens')
        .where({ id: row.id })
        .update({ consumed_at: trx.fn.now() });

      const user = await trx('users').where({ id: row.user_id, is_active: true }).first();
      return user || null;
    });
  }

  // ─── Sesiones ──────────────────────────────────────────────────────────────

  async createSession({ userId, rawToken, expiresAt, ip, userAgent }) {
    const [row] = await this.db('sessions')
      .insert({
        user_id:     userId,
        token_hash:  hashToken(rawToken),
        ip:          ip || null,
        user_agent:  (userAgent || '').slice(0, 255) || null,
        expires_at:  expiresAt,
      })
      .returning(['id', 'expires_at']);
    return row;
  }

  /**
   * Sesión válida + usuario, a partir del token crudo.
   * Devuelve null si la sesión no existe, fue revocada, expiró o el usuario está inactivo.
   */
  async findValidSession(rawToken) {
    const row = await this.db('sessions as se')
      .join('users as u', 'u.id', 'se.user_id')
      .where('se.token_hash', hashToken(rawToken))
      .whereNull('se.revoked_at')
      .where('se.expires_at', '>', this.db.fn.now())
      .where('u.is_active', true)
      .select(
        'se.id as session_id',
        'u.id as user_id',
        'u.email',
        'u.role',
        'u.school_id',
        'u.first_name',
        'u.last_name',
      )
      .first();
    return row || null;
  }

  async touchSession(sessionId) {
    await this.db('sessions').where({ id: sessionId }).update({ last_used_at: this.db.fn.now() });
  }

  async revokeSession(rawToken) {
    await this.db('sessions')
      .where({ token_hash: hashToken(rawToken) })
      .whereNull('revoked_at')
      .update({ revoked_at: this.db.fn.now() });
  }

  async revokeAllUserSessions(userId) {
    await this.db('sessions')
      .where({ user_id: userId })
      .whereNull('revoked_at')
      .update({ revoked_at: this.db.fn.now() });
  }
}

module.exports = { AuthKnexRepository };
