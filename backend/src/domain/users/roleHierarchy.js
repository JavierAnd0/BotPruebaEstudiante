'use strict';

/**
 * Jerarquía de gestión de usuarios del colegio.
 *
 * Define qué roles puede crear / editar / gestionar un actor, para evitar
 * escaladas de privilegio (p. ej. un coordinador creándose un `school_admin`,
 * o promoviendo su propia cuenta).
 */
const MANAGEABLE_BY = Object.freeze({
  school_admin: ['school_admin', 'coordinator', 'teacher'],
  coordinator:  ['teacher'],
});

/**
 * @param {string} actorRole
 * @returns {string[]} roles que el actor puede asignar / gestionar
 */
function assignableRoles(actorRole) {
  return MANAGEABLE_BY[actorRole] ? [...MANAGEABLE_BY[actorRole]] : [];
}

/**
 * @param {string} actorRole
 * @param {string} targetRole
 * @returns {boolean}
 */
function canManageRole(actorRole, targetRole) {
  return assignableRoles(actorRole).includes(targetRole);
}

module.exports = { assignableRoles, canManageRole, MANAGEABLE_BY };
